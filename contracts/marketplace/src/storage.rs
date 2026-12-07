use soroban_sdk::{panic_with_error, Address, Env, Vec};

use carbonveritas_shared::constants::{TTL_BUMP, TTL_THRESHOLD};
use carbonveritas_shared::credit_metadata::Offer;

const OFFER_PREFIX: &str = "o";
const SELLER_LIST_PREFIX: &str = "s";
const ALL_OFFERS_KEY: &str = "all";
const CREDIT_REGISTRY_KEY: &str = "cr";
const REVENUE_SPLIT_KEY: &str = "rs";
const ADMIN_KEY: &str = "adm";

pub fn next_offer_id(env: &Env) -> u64 {
    let counter_key = 0u64;
    let counter: u64 = env.storage().instance().get(&counter_key).unwrap_or(0);
    env.storage().instance().set(&counter_key, &(counter + 1));
    counter + 1
}

pub fn write_offer(env: &Env, offer_id: u64, offer: &Offer) {
    let key = (OFFER_PREFIX, offer_id);
    env.storage().persistent().set(&key, offer);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_offer(env: &Env, offer_id: u64) -> Offer {
    let key = (OFFER_PREFIX, offer_id);
    let offer: Offer = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| panic_with_error!(env, carbonveritas_shared::errors::Error::OfferNotFound));
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
    offer
}

pub fn add_offer_to_seller(env: &Env, seller: &Address, offer_id: u64) {
    let key = (SELLER_LIST_PREFIX, seller.clone());
    let mut list: Vec<u64> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| Vec::new(env));
    list.push_back(offer_id);
    env.storage().persistent().set(&key, &list);
    env.storage()
        .persistent()
        .extend_ttl(&key, TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_offers_by_seller(env: &Env, seller: &Address) -> Vec<u64> {
    let key = (SELLER_LIST_PREFIX, seller.clone());
    env.storage()
        .persistent()
        .get(&key)
        .unwrap_or_else(|| Vec::new(env))
}

pub fn add_offer_to_all(env: &Env, offer_id: u64) {
    let mut list: Vec<u64> = env
        .storage()
        .instance()
        .get(&ALL_OFFERS_KEY)
        .unwrap_or_else(|| Vec::new(env));
    list.push_back(offer_id);
    env.storage().instance().set(&ALL_OFFERS_KEY, &list);
}

pub fn read_all_offer_ids(env: &Env) -> Vec<u64> {
    env.storage()
        .instance()
        .get(&ALL_OFFERS_KEY)
        .unwrap_or_else(|| Vec::new(env))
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

pub fn write_revenue_split(env: &Env, addr: &Address) {
    env.storage().instance().set(&REVENUE_SPLIT_KEY, addr);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_BUMP);
}

pub fn read_revenue_split(env: &Env) -> Option<Address> {
    env.storage().instance().get(&REVENUE_SPLIT_KEY)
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
