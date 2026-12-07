use soroban_sdk::{panic_with_error, vec, Address, Env, Vec};

use carbonveritas_shared::constants::{DataKey, TTL_BUMP, TTL_THRESHOLD};
use carbonveritas_shared::credit_metadata::{ApprovalRecord, ContractConfig, CreditMetadata};
use carbonveritas_shared::errors::Error;

const CREDIT_PREFIX: &str = "c";
const OWNER_PREFIX: &str = "o";
const APPROVAL_PREFIX: &str = "a";
const ISSUER_LIST_PREFIX: &str = "il";
const OWNER_LIST_PREFIX: &str = "ol";
const VERIFIER_LIST_KEY: &str = "vl";
const VERIFIER_STAKE_KEY: &str = "vs";

pub fn next_credit_id(env: &Env) -> u64 {
    let counter: u64 = env
        .storage()
        .instance()
        .get(&DataKey::CreditCounter)
        .unwrap_or(0);
    env.storage()
        .instance()
        .set(&DataKey::CreditCounter, &(counter + 1));
    counter + 1
}

pub fn write_credit(env: &Env, id: u64, metadata: &CreditMetadata) {
    let key = (CREDIT_PREFIX, id);
    env.storage().persistent().set(&key, metadata);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_credit(env: &Env, id: u64) -> CreditMetadata {
    let key = (CREDIT_PREFIX, id);
    let credit: CreditMetadata = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| panic_with_error!(env, Error::CreditNotFound));
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
    credit
}

pub fn write_owner(env: &Env, credit_id: u64, owner: &Address) {
    let key = (OWNER_PREFIX, credit_id);
    env.storage().persistent().set(&key, owner);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_owner(env: &Env, credit_id: u64) -> Address {
    let key = (OWNER_PREFIX, credit_id);
    let owner: Address = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| panic_with_error!(env, Error::CreditNotFound));
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
    owner
}

pub fn write_approval(env: &Env, credit_id: u64, record: &ApprovalRecord) {
    let key = (APPROVAL_PREFIX, credit_id);
    let mut records: Vec<ApprovalRecord> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| vec![env]);
    records.push_back(record.clone());
    env.storage().persistent().set(&key, &records);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn has_approval(env: &Env, credit_id: u64, verifier: &Address) -> bool {
    let records: Vec<ApprovalRecord> = env
        .storage()
        .persistent()
        .get(&(APPROVAL_PREFIX, credit_id))
        .unwrap_or_else(|| vec![env]);
    for i in 0..records.len() {
        if let Some(r) = records.get(i) {
            if r.verifier == *verifier {
                return true;
            }
        }
    }
    false
}

pub fn count_approvals(env: &Env, credit_id: u64) -> u32 {
    let records: Vec<ApprovalRecord> = env
        .storage()
        .persistent()
        .get(&(APPROVAL_PREFIX, credit_id))
        .unwrap_or_else(|| vec![env]);
    let mut count = 0;
    for i in 0..records.len() {
        if let Some(r) = records.get(i) {
            if r.approved {
                count += 1;
            }
        }
    }
    count
}

pub fn count_rejections(env: &Env, credit_id: u64) -> u32 {
    let records: Vec<ApprovalRecord> = env
        .storage()
        .persistent()
        .get(&(APPROVAL_PREFIX, credit_id))
        .unwrap_or_else(|| vec![env]);
    let mut count = 0;
    for i in 0..records.len() {
        if let Some(r) = records.get(i) {
            if !r.approved {
                count += 1;
            }
        }
    }
    count
}

pub fn read_provenance(env: &Env, credit_id: u64) -> Vec<ApprovalRecord> {
    env.storage()
        .persistent()
        .get(&(APPROVAL_PREFIX, credit_id))
        .unwrap_or_else(|| vec![env])
}

pub fn add_credit_to_issuer(env: &Env, issuer: &Address, credit_id: u64) {
    let key = (ISSUER_LIST_PREFIX, issuer.clone());
    let mut list: Vec<u64> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| vec![env]);
    list.push_back(credit_id);
    env.storage().persistent().set(&key, &list);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_credits_by_issuer(env: &Env, issuer: &Address, offset: u32, limit: u32) -> Vec<u64> {
    let list: Vec<u64> = env
        .storage()
        .persistent()
        .get(&(ISSUER_LIST_PREFIX, issuer.clone()))
        .unwrap_or_else(|| vec![env]);
    let end = core::cmp::min(offset.saturating_add(limit), list.len());
    if offset >= list.len() {
        return vec![env];
    }
    let mut result = vec![env];
    for i in offset..end {
        if let Some(val) = list.get(i) {
            result.push_back(val);
        }
    }
    result
}

pub fn add_credit_to_owner(env: &Env, owner: &Address, credit_id: u64) {
    let key = (OWNER_LIST_PREFIX, owner.clone());
    let mut list: Vec<u64> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| vec![env]);
    list.push_back(credit_id);
    env.storage().persistent().set(&key, &list);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn remove_credit_from_owner(env: &Env, owner: &Address, credit_id: u64) {
    let key = (OWNER_LIST_PREFIX, owner.clone());
    let list: Vec<u64> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| vec![env]);
    let mut new_list = vec![env];
    for i in 0..list.len() {
        if let Some(id) = list.get(i) {
            if id != credit_id {
                new_list.push_back(id);
            }
        }
    }
    env.storage().persistent().set(&key, &new_list);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_credits_by_owner(env: &Env, owner: &Address) -> Vec<u64> {
    env.storage()
        .persistent()
        .get(&(OWNER_LIST_PREFIX, owner.clone()))
        .unwrap_or_else(|| vec![env])
}

pub fn has_config(env: &Env) -> bool {
    env.storage().instance().has(&DataKey::ContractConfig)
}

pub fn write_config(env: &Env, config: &ContractConfig) {
    env.storage()
        .instance()
        .set(&DataKey::ContractConfig, config);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_config(env: &Env) -> ContractConfig {
    env.storage()
        .instance()
        .get(&DataKey::ContractConfig)
        .unwrap()
}

pub fn read_admin(env: &Env) -> Address {
    let config = read_config(env);
    config.admin
}

pub fn read_verifiers(env: &Env) -> Vec<Address> {
    env.storage()
        .instance()
        .get(&VERIFIER_LIST_KEY)
        .unwrap_or_else(|| vec![env])
}

pub fn write_verifiers(env: &Env, verifiers: &Vec<Address>) {
    env.storage()
        .instance()
        .set(&VERIFIER_LIST_KEY, verifiers);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

pub fn write_verifier_stake(env: &Env, addr: &Address) {
    env.storage().instance().set(&VERIFIER_STAKE_KEY, addr);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_verifier_stake(env: &Env) -> Option<Address> {
    env.storage().instance().get(&VERIFIER_STAKE_KEY)
}

pub fn is_verifier(env: &Env, addr: &Address) -> bool {
    let verifiers = read_verifiers(env);
    for i in 0..verifiers.len() {
        if let Some(v) = verifiers.get(i) {
            if v == *addr {
                return true;
            }
        }
    }
    false
}

const BRIDGE_PREFIX: &str = "b";

pub fn is_authorized_bridge(env: &Env, bridge: &Address) -> bool {
    env.storage()
        .instance()
        .get(&(BRIDGE_PREFIX, bridge.clone()))
        .unwrap_or(false)
}

pub fn set_authorized_bridge(env: &Env, bridge: &Address, authorized: bool) {
    env.storage()
        .instance()
        .set(&(BRIDGE_PREFIX, bridge.clone()), &authorized);
}

const RETIRER_PREFIX: &str = "r";

/// Returns true if `retirer` is a contract authorized to mark credits as retired
/// (e.g. the RetirementTracker or MerkleBridge). Only these contracts may call
/// `mark_retired`, preventing unauthorized accounts from burning credits.
pub fn is_authorized_retirer(env: &Env, retirer: &Address) -> bool {
    env.storage()
        .instance()
        .get(&(RETIRER_PREFIX, retirer.clone()))
        .unwrap_or(false)
}

pub fn set_authorized_retirer(env: &Env, retirer: &Address, authorized: bool) {
    env.storage()
        .instance()
        .set(&(RETIRER_PREFIX, retirer.clone()), &authorized);
}
