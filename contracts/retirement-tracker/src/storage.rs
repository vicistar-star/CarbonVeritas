use soroban_sdk::{Address, Env, String, Vec};

use carbonveritas_shared::constants::{TTL_BUMP, TTL_THRESHOLD};
use carbonveritas_shared::credit_metadata::RetirementRecord;

const RETIRED_PREFIX: &str = "r";
const BENEFICIARY_PREFIX: &str = "b";
const CREDIT_REGISTRY_KEY: &str = "cr";
const ADMIN_KEY: &str = "adm";

pub fn write_retirement_record(env: &Env, credit_id: u64, record: &RetirementRecord) {
    let key = (RETIRED_PREFIX, credit_id);
    env.storage().persistent().set(&key, record);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_retirement_record(env: &Env, credit_id: u64) -> Option<RetirementRecord> {
    let key = (RETIRED_PREFIX, credit_id);
    let val: Option<RetirementRecord> = env.storage().persistent().get(&key);
    if val.is_some() {
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
    }
    val
}

pub fn is_retired(env: &Env, credit_id: u64) -> bool {
    env.storage()
        .persistent()
        .has(&(RETIRED_PREFIX, credit_id))
}

pub fn add_retirement_to_beneficiary(env: &Env, beneficiary: &String, credit_id: u64) {
    let key = (BENEFICIARY_PREFIX, beneficiary.clone());
    let mut list: Vec<u64> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| Vec::new(env));
    list.push_back(credit_id);
    env.storage().persistent().set(&key, &list);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_retirements_by_beneficiary(
    env: &Env,
    beneficiary: &String,
    offset: u32,
    limit: u32,
) -> Vec<RetirementRecord> {
    let ids: Vec<u64> = env
        .storage()
        .persistent()
        .get(&(BENEFICIARY_PREFIX, beneficiary.clone()))
        .unwrap_or_else(|| Vec::new(env));
    let end = core::cmp::min(offset.saturating_add(limit), ids.len());
    if offset >= ids.len() {
        return Vec::new(env);
    }
    let mut result = Vec::new(env);
    for i in offset..end {
        if let Some(id) = ids.get(i) {
            if let Some(record) = read_retirement_record(env, id) {
                result.push_back(record);
            }
        }
    }
    result
}

pub fn write_credit_registry(env: &Env, addr: &Address) {
    env.storage().instance().set(&CREDIT_REGISTRY_KEY, addr);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_credit_registry(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&CREDIT_REGISTRY_KEY)
        .unwrap()
}

pub fn write_admin(env: &Env, admin: &Address) {
    env.storage().instance().set(&ADMIN_KEY, admin);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_admin(env: &Env) -> Address {
    env.storage().instance().get(&ADMIN_KEY).unwrap()
}

pub fn has_admin(env: &Env) -> bool {
    env.storage().instance().has(&ADMIN_KEY)
}
