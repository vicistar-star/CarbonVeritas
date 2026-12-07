#![no_std]

use soroban_sdk::{contract, contractimpl, panic_with_error, Address, Env, String, Vec, symbol_short, token};

use carbonveritas_shared::constants::{MAX_BENEFICIARIES, TTL_BUMP, TTL_THRESHOLD};
use carbonveritas_shared::credit_metadata::RevenueConfig;
use carbonveritas_shared::errors::Error;

#[cfg(test)]
mod test;

#[contract]
pub struct RevenueSplit;

#[contractimpl]
impl RevenueSplit {
    pub fn init(env: Env, admin: Address, protocol_fee_address: Address) {
        if env.storage().instance().has(&symbol_short!("admin")) {
            panic_with_error!(&env, Error::AlreadyExists);
        }
        admin.require_auth();
        env.storage().instance().set(&symbol_short!("admin"), &admin);
        env.storage().instance().set(&symbol_short!("fee_addr"), &protocol_fee_address);
        env.storage()
            .instance()
            .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
    }

    /// Configure revenue split beneficiaries for a project.
    /// Each beneficiary gets a share in basis points (bps). The sum of all
    /// shares must equal exactly 10000 (100.00%) to ensure complete distribution.
    /// Protocol fee is applied on top of the total via distribute().
    pub fn configure(
        env: Env,
        admin: Address,
        project_id: String,
        beneficiaries: Vec<(Address, u32)>,
    ) {
        let stored_admin: Address = env.storage().instance().get(&symbol_short!("admin")).unwrap();
        admin.require_auth();
        if admin != stored_admin {
            panic_with_error!(&env, Error::NotAuthorized);
        }

        if project_id.is_empty() || beneficiaries.is_empty() || beneficiaries.len() > MAX_BENEFICIARIES {
            panic_with_error!(&env, Error::InvalidInput);
        }
        
        let mut total_bps: u32 = 0;
        for i in 0..beneficiaries.len() {
            if let Some((addr_i, bps)) = beneficiaries.get(i) {
                if bps == 0 {
                    panic_with_error!(&env, Error::InvalidInput);
                }
                for j in (i + 1)..beneficiaries.len() {
                    if let Some((addr_j, _)) = beneficiaries.get(j) {
                        if addr_i == addr_j {
                            panic_with_error!(&env, Error::InvalidInput);
                        }
                    }
                }
                total_bps = total_bps
                    .checked_add(bps)
                    .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidInput));
            }
        }

        if total_bps != 10000 {
            panic_with_error!(&env, Error::InvalidInput);
        }

        let beneficiary_count = beneficiaries.len();
        let config = RevenueConfig {
            project_id: project_id.clone(),
            beneficiaries,
            protocol_fee_bps: carbonveritas_shared::constants::PROTOCOL_FEE_BPS,
        };
        env.storage().persistent().set(&project_id, &config);
        env.storage()
            .persistent()
            .extend_ttl(&project_id, TTL_THRESHOLD, TTL_BUMP);
        env.events().publish((symbol_short!("rev_cfg"), project_id), beneficiary_count);
    }

    /// Distribute payment among configured beneficiaries.
    /// First deducts the protocol fee (to the fee address), then splits the
    /// remaining amount proportionally according to each beneficiary's bps share.
    /// Uses i128 arithmetic with checked semantics from token client.
    pub fn distribute(env: Env, caller: Address, project_id: String, asset: Address, amount: i128) -> bool {
        caller.require_auth();
        if amount <= 0 {
            panic_with_error!(&env, Error::InvalidInput);
        }
        let config: RevenueConfig = env
            .storage()
            .persistent()
            .get(&project_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotFound));
        env.storage()
            .persistent()
            .extend_ttl(&project_id, TTL_THRESHOLD, TTL_BUMP);
        
        let client = token::Client::new(&env, &asset);
        
        let fee_address: Address = env.storage().instance().get(&symbol_short!("fee_addr")).unwrap();
        let fee = amount
            .checked_mul(config.protocol_fee_bps as i128)
            .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidInput))
            / 10000;
        let net_amount = amount - fee;

        if fee > 0 {
            client.transfer(&caller, &fee_address, &fee);
        }

        for i in 0..config.beneficiaries.len() {
            if let Some((beneficiary, bps)) = config.beneficiaries.get(i) {
                let share = net_amount
                    .checked_mul(bps as i128)
                    .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidInput))
                    / 10000;
                if share > 0 {
                    client.transfer(&caller, &beneficiary, &share);
                }
            }
        }

        env.events().publish((symbol_short!("rev_dist"), project_id, asset), amount);
        
        true
    }

    pub fn get_config(env: Env, project_id: String) -> RevenueConfig {
        let config: RevenueConfig = env
            .storage()
            .persistent()
            .get(&project_id)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotFound));
        env.storage()
            .persistent()
            .extend_ttl(&project_id, TTL_THRESHOLD, TTL_BUMP);
        config
    }
}
