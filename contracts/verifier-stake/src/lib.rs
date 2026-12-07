#![no_std]

use soroban_sdk::{contract, contractimpl, panic_with_error, Address, Env, Vec, symbol_short, token};

use carbonveritas_shared::constants::{
    COOLDOWN_PERIOD_SECONDS, MIN_STAKE_AMOUNT, TTL_BUMP, TTL_THRESHOLD,
};
use carbonveritas_shared::credit_metadata::Verifier;
use carbonveritas_shared::errors::Error;

const LAST_STAKE_PREFIX: &str = "ls";

#[cfg(test)]
mod test;

#[contract]
pub struct VerifierStake;

#[contractimpl]
impl VerifierStake {
    pub fn init(env: Env, admin: Address, staking_asset: Address) {
        if env.storage().instance().has(&symbol_short!("admin")) {
            panic_with_error!(&env, Error::AlreadyExists);
        }
        admin.require_auth();
        env.storage().instance().set(&symbol_short!("admin"), &admin);
        env.storage().instance().set(&symbol_short!("asset"), &staking_asset);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
    }

    /// Register as a verifier by staking the minimum collateral.
    /// Transfers MIN_STAKE_AMOUNT from the verifier to this contract.
    /// Verifiers start with a reputation score of 100.
    pub fn register(env: Env, verifier: Address) -> bool {
        verifier.require_auth();
        if env.storage().persistent().has(&verifier) {
            panic_with_error!(&env, Error::VerifierAlreadyRegistered);
        }

        let asset: Address = env.storage().instance().get(&symbol_short!("asset")).unwrap();
        let client = token::Client::new(&env, &asset);
        client.transfer(&verifier, &env.current_contract_address(), &MIN_STAKE_AMOUNT);

        let now = env.ledger().timestamp();
        let record = Verifier {
            address: verifier.clone(),
            total_staked: MIN_STAKE_AMOUNT,
            reputation_score: 100,
            approval_count: 0,
            rejection_count: 0,
            last_heartbeat: now,
            registered_at: now,
        };
        env.storage().persistent().set(&verifier, &record);
        env.storage()
            .persistent()
            .extend_ttl(&verifier, TTL_THRESHOLD, TTL_BUMP);
        let stake_key = (LAST_STAKE_PREFIX, verifier.clone());
        env.storage().persistent().set(&stake_key, &now);
        env.storage()
            .persistent()
            .extend_ttl(&stake_key, TTL_THRESHOLD, TTL_BUMP);

        let mut list: Vec<Address> = env.storage().instance().get(&symbol_short!("v_list")).unwrap_or_else(|| Vec::new(&env));
        list.push_back(verifier.clone());
        env.storage().instance().set(&symbol_short!("v_list"), &list);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_BUMP);

        env.events().publish((symbol_short!("v_reg"), verifier.clone()), MIN_STAKE_AMOUNT);

        true
    }

    pub fn stake(env: Env, verifier: Address, amount: i128) -> bool {
        verifier.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidInput);
        }
        let mut record: Verifier = env
            .storage()
            .persistent()
            .get(&verifier)
            .unwrap_or_else(|| panic_with_error!(&env, Error::VerifierNotFound));
        
        let asset: Address = env.storage().instance().get(&symbol_short!("asset")).unwrap();
        let client = token::Client::new(&env, &asset);
        client.transfer(&verifier, &env.current_contract_address(), &amount);

        record.total_staked = record.total_staked.checked_add(amount)
            .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidInput));
        env.storage().persistent().set(&verifier, &record);
        env.storage()
            .persistent()
            .extend_ttl(&verifier, TTL_THRESHOLD, TTL_BUMP);

        let stake_key = (LAST_STAKE_PREFIX, verifier.clone());
        env.storage().persistent().set(&stake_key, &env.ledger().timestamp());
        env.storage()
            .persistent()
            .extend_ttl(&stake_key, TTL_THRESHOLD, TTL_BUMP);

        env.events().publish((symbol_short!("v_stake"), verifier.clone()), amount);
        true
    }

    /// Slash a verifier's stake as a penalty for malicious behavior.
    /// Reduces their total_staked and decrements reputation by 10 points
    /// (using saturating_sub to prevent underflow). Only callable by admin.
    /// Slashed funds accumulate in `slashed_pool` and can be withdrawn by admin.
    pub fn slash(env: Env, admin: Address, verifier: Address, amount: i128) -> bool {
        let stored_admin: Address = env.storage().instance().get(&symbol_short!("admin")).unwrap();
        admin.require_auth();
        if admin != stored_admin {
            panic_with_error!(&env, Error::NotAuthorized);
        }

        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidInput);
        }
        let mut record: Verifier = env
            .storage()
            .persistent()
            .get(&verifier)
            .unwrap_or_else(|| panic_with_error!(&env, Error::VerifierNotFound));
        
        if amount > record.total_staked {
            panic_with_error!(&env, Error::InsufficientStake);
        }
        record.total_staked = record.total_staked.checked_sub(amount)
            .unwrap_or_else(|| panic_with_error!(&env, Error::InsufficientStake));
        record.reputation_score = record.reputation_score.saturating_sub(10);
        env.storage().persistent().set(&verifier, &record);
        env.storage()
            .persistent()
            .extend_ttl(&verifier, TTL_THRESHOLD, TTL_BUMP);

        let pool: i128 = env.storage().instance().get(&symbol_short!("slash_pl")).unwrap_or(0);
        let new_pool = pool.checked_add(amount)
            .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidInput));
        env.storage().instance().set(&symbol_short!("slash_pl"), &new_pool);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_BUMP);

        env.events().publish((symbol_short!("v_slash"), verifier.clone()), amount);
        
        true
    }

    /// Withdraw accumulated slashed funds to a treasury/recipient address. Admin-only.
    pub fn withdraw_slashed(env: Env, admin: Address, to: Address) -> i128 {
        let stored_admin: Address = env.storage().instance().get(&symbol_short!("admin")).unwrap();
        admin.require_auth();
        if admin != stored_admin {
            panic_with_error!(&env, Error::NotAuthorized);
        }

        let pool: i128 = env.storage().instance().get(&symbol_short!("slash_pl")).unwrap_or(0);
        if pool <= 0 {
            return 0;
        }
        let asset: Address = env.storage().instance().get(&symbol_short!("asset")).unwrap();
        let client = token::Client::new(&env, &asset);
        client.transfer(&env.current_contract_address(), &to, &pool);

        env.storage().instance().set(&symbol_short!("slash_pl"), &0i128);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
        pool
    }

    /// Unregister as a verifier and reclaim staked tokens.
    /// Requires a cooldown period (COOLDOWN_PERIOD_SECONDS) from registration
    /// or last stake to prevent flash-stake attacks. Transfers the full stake back.
    pub fn unregister(env: Env, verifier: Address) -> bool {
        verifier.require_auth();
        let record: Verifier = env
            .storage()
            .persistent()
            .get(&verifier)
            .unwrap_or_else(|| panic_with_error!(&env, Error::VerifierNotFound));
        
        let stake_key = (LAST_STAKE_PREFIX, verifier.clone());
        let last_stake_at: u64 = env.storage().persistent().get(&stake_key).unwrap_or(record.registered_at);
        let cooldown_anchor = core::cmp::max(record.registered_at, last_stake_at);
        let elapsed = env.ledger().timestamp().saturating_sub(cooldown_anchor);
        if elapsed < COOLDOWN_PERIOD_SECONDS {
            panic_with_error!(&env, Error::CooldownActive);
        }

        if record.total_staked > 0 {
            let asset: Address = env.storage().instance().get(&symbol_short!("asset")).unwrap();
            let client = token::Client::new(&env, &asset);
            client.transfer(&env.current_contract_address(), &verifier, &record.total_staked);
        }

        env.storage().persistent().remove(&verifier);
        env.storage().persistent().remove(&stake_key);
        
        let list: Vec<Address> = env.storage().instance().get(&symbol_short!("v_list")).unwrap_or_else(|| Vec::new(&env));
        let mut new_list = Vec::new(&env);
        for i in 0..list.len() {
            if let Some(v) = list.get(i) {
                if v != verifier {
                    new_list.push_back(v);
                }
            }
        }
        env.storage().instance().set(&symbol_short!("v_list"), &new_list);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
        env.events().publish((symbol_short!("v_unreg"), verifier.clone()), record.total_staked);

        true
    }

    pub fn get_verifier(env: Env, verifier: Address) -> Verifier {
        let record: Verifier = env
            .storage()
            .persistent()
            .get(&verifier)
            .unwrap_or_else(|| panic_with_error!(&env, Error::VerifierNotFound));
        env.storage()
            .persistent()
            .extend_ttl(&verifier, TTL_THRESHOLD, TTL_BUMP);
        record
    }

    pub fn is_verifier(env: Env, verifier: Address) -> bool {
        env.storage().persistent().has(&verifier)
    }

    pub fn get_all_verifiers(env: Env) -> Vec<Verifier> {
        let list: Vec<Address> = env.storage().instance().get(&symbol_short!("v_list")).unwrap_or_else(|| Vec::new(&env));
        let mut result = Vec::new(&env);
        for i in 0..list.len() {
            if let Some(addr) = list.get(i) {
                if let Some(v) = env.storage().persistent().get::<Address, Verifier>(&addr) {
                    result.push_back(v);
                }
            }
        }
        result
    }

    pub fn update_heartbeat(env: Env, verifier: Address) {
        verifier.require_auth();
        let mut record: Verifier = env
            .storage()
            .persistent()
            .get(&verifier)
            .unwrap_or_else(|| panic_with_error!(&env, Error::VerifierNotFound));
        record.last_heartbeat = env.ledger().timestamp();
        env.storage().persistent().set(&verifier, &record);
        env.storage()
            .persistent()
            .extend_ttl(&verifier, TTL_THRESHOLD, TTL_BUMP);
        env.events().publish((symbol_short!("v_hb"), verifier.clone()), record.last_heartbeat);
    }
}
