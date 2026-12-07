use soroban_sdk::{contracttype, Address, BytesN, Env, String};

use carbonveritas_shared::constants::{TTL_BUMP, TTL_THRESHOLD};

#[contracttype]
pub struct RegistryRoot {
    pub root: BytesN<32>,
    pub block_height: u64,
    pub updated_at: u64,
}

#[contracttype]
pub enum DataKey {
    Admin,
    CreditRegistry,
    RegistryRoot(String),
    BridgedStatus(String, String), // (registry, serial)
}

pub fn read_admin(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::Admin).unwrap()
}

pub fn write_admin(env: &Env, admin: &Address) {
    env.storage().instance().set(&DataKey::Admin, admin);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_credit_registry(env: &Env) -> Address {
    env.storage().instance().get(&DataKey::CreditRegistry).unwrap()
}

pub fn write_credit_registry(env: &Env, credit_registry: &Address) {
    env.storage().instance().set(&DataKey::CreditRegistry, credit_registry);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_registry_root(env: &Env, registry: &String) -> Option<RegistryRoot> {
    let key = DataKey::RegistryRoot(registry.clone());
    let val: Option<RegistryRoot> = env.storage().persistent().get(&key);
    if val.is_some() {
        env.storage().persistent().extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
    }
    val
}

pub fn write_registry_root(env: &Env, registry: &String, root_info: &RegistryRoot) {
    let key = DataKey::RegistryRoot(registry.clone());
    env.storage().persistent().set(&key, root_info);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn is_bridged(env: &Env, registry: &String, serial: &String) -> bool {
    let key = DataKey::BridgedStatus(registry.clone(), serial.clone());
    env.storage().persistent().has(&key)
}

pub fn set_bridged(env: &Env, registry: &String, serial: &String) {
    let key = DataKey::BridgedStatus(registry.clone(), serial.clone());
    env.storage().persistent().set(&key, &true);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}
