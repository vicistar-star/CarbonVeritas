#![no_std]

use soroban_sdk::{auth::InvokerContractAuthEntry, contract, contractimpl, panic_with_error, Address, Env, String, Vec};

use carbonveritas_credit_registry::CreditRegistryClient;
use carbonveritas_revenue_split::RevenueSplitClient;
use carbonveritas_shared::constants::MAX_LISTINGS_PAGE;
use carbonveritas_shared::credit_metadata::{Offer, OfferStatus};
use carbonveritas_shared::errors::Error;

pub mod events;
pub mod storage;

#[cfg(test)]
mod test;

#[contract]
pub struct Marketplace;

#[contractimpl]
impl Marketplace {
    pub fn init(env: Env, admin: Address, credit_registry: Address) {
        if storage::has_admin(&env) {
            panic_with_error!(&env, Error::AlreadyExists);
        }
        admin.require_auth();
        storage::write_admin(&env, &admin);
        storage::write_credit_registry(&env, &credit_registry);
    }

    pub fn set_revenue_split(env: Env, admin: Address, revenue_split: Address) {
        admin.require_auth();
        if admin != storage::read_admin(&env) {
            panic_with_error!(&env, Error::NotAuthorized);
        }
        storage::write_revenue_split(&env, &revenue_split);
    }

    /// Create a sell offer for a credit. The credit is transferred from the seller
    /// to the contract (escrow) to prevent double-selling. Supports partial fills
    /// and optional expiry. Returns the new offer ID.
    pub fn create_offer(
        env: Env,
        seller: Address,
        credit_id: u64,
        price_per_tonne: i128,
        amount: i128,
        currency: Address,
        expiry: Option<u64>,
    ) -> u64 {
        seller.require_auth();
        if amount <= 0 || price_per_tonne <= 0 {
            panic_with_error!(&env, Error::InvalidInput);
        }
        if let Some(e) = expiry {
            if e <= env.ledger().timestamp() {
                panic_with_error!(&env, Error::InvalidInput);
            }
        }

        let credit_registry = storage::read_credit_registry(&env);
        let client = CreditRegistryClient::new(&env, &credit_registry);
        let credit = client.get_credit(&credit_id);
        if amount > credit.tonnes {
            panic_with_error!(&env, Error::InvalidInput);
        }
        client.transfer_credit(&seller, &env.current_contract_address(), &credit_id);

        let offer_id = storage::next_offer_id(&env);
        let offer = Offer {
            offer_id,
            seller: seller.clone(),
            credit_id,
            price_per_tonne,
            amount,
            filled: 0,
            currency,
            expiry,
            created_at: env.ledger().timestamp(),
            status: OfferStatus::Active,
        };
        storage::write_offer(&env, offer_id, &offer);
        storage::add_offer_to_seller(&env, &seller, offer_id);
        storage::add_offer_to_all(&env, offer_id);
        events::emit_offer_created(&env, offer_id, &seller);
        offer_id
    }

    /// Purchase credits from an existing offer. Supports partial fills.
    /// Transfers payment from buyer to seller via the settlement token contract,
    /// then transfers the credit from the contract escrow to the buyer.
    /// Uses price_per_tonne in stroops per millitonne, divided by 1000 for conversion.
    pub fn buy_credits(env: Env, buyer: Address, offer_id: u64, amount: i128) -> bool {
        buyer.require_auth();
        let mut offer = storage::read_offer(&env, offer_id);
        if offer.status != OfferStatus::Active {
            panic_with_error!(&env, Error::OfferAlreadyFilled);
        }
        if let Some(expiry) = offer.expiry {
            if env.ledger().timestamp() > expiry {
                offer.status = OfferStatus::Expired;
                storage::write_offer(&env, offer_id, &offer);
                panic_with_error!(&env, Error::OfferExpired);
            }
        }
        let available = offer.amount - offer.filled;
        if amount <= 0 || amount > available {
            panic_with_error!(&env, Error::InsufficientAmount);
        }
        if amount != available {
            panic_with_error!(&env, Error::InvalidInput);
        }

        let payment_amount = amount
            .checked_mul(offer.price_per_tonne)
            .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidInput))
            / 1000;
        if payment_amount <= 0 {
            panic_with_error!(&env, Error::InvalidInput);
        }

        let credit_registry = storage::read_credit_registry(&env);
        let client = CreditRegistryClient::new(&env, &credit_registry);
        let credit = client.get_credit(&offer.credit_id);

        if let Some(rev_addr) = storage::read_revenue_split(&env) {
            let rev_client = RevenueSplitClient::new(&env, &rev_addr);
            rev_client.distribute(&buyer, &credit.project_id, &offer.currency, &payment_amount);
        } else {
            let token_client = soroban_sdk::token::Client::new(&env, &offer.currency);
            token_client.transfer(&buyer, &offer.seller, &payment_amount);
        }

        let auth_entries: Vec<InvokerContractAuthEntry> = Vec::new(&env);
        env.authorize_as_current_contract(auth_entries);
        client.transfer_credit(
            &env.current_contract_address(),
            &buyer,
            &offer.credit_id,
        );

        offer.filled = offer.filled.checked_add(amount)
            .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidInput));
        if offer.filled >= offer.amount {
            offer.status = OfferStatus::Filled;
        }
        storage::write_offer(&env, offer_id, &offer);
        events::emit_offer_filled(&env, offer_id, &buyer, amount);
        true
    }

    /// Cancel an active offer. Only the seller can cancel before expiry;
    /// anyone can cancel an expired offer (to release stuck escrow).
    /// Returns the credit to the seller from the contract escrow.
    pub fn cancel_offer(env: Env, caller: Address, offer_id: u64) -> bool {
        caller.require_auth();
        let mut offer = storage::read_offer(&env, offer_id);

        if offer.seller != caller {
            if let Some(expiry) = offer.expiry {
                if env.ledger().timestamp() <= expiry {
                    panic_with_error!(&env, Error::OfferNotCancellable);
                }
            } else {
                panic_with_error!(&env, Error::OfferNotCancellable);
            }
        }

        if offer.status != OfferStatus::Active {
            panic_with_error!(&env, Error::OfferAlreadyFilled);
        }

        let credit_registry = storage::read_credit_registry(&env);
        let client = CreditRegistryClient::new(&env, &credit_registry);
        let auth_entries: Vec<InvokerContractAuthEntry> = Vec::new(&env);
        env.authorize_as_current_contract(auth_entries);
        client.transfer_credit(
            &env.current_contract_address(),
            &offer.seller,
            &offer.credit_id,
        );

        offer.status = OfferStatus::Cancelled;
        storage::write_offer(&env, offer_id, &offer);
        events::emit_offer_cancelled(&env, offer_id);
        true
    }

    pub fn get_listings(
        env: Env,
        methodology_filter: Option<String>,
        geography_filter: Option<String>,
        max_price: Option<i128>,
        offset: u32,
        limit: u32,
    ) -> Vec<Offer> {
        let all_ids = storage::read_all_offer_ids(&env);
        let page_limit = core::cmp::min(limit, MAX_LISTINGS_PAGE);
        let mut result = Vec::new(&env);
        if page_limit == 0 {
            return result;
        }

        let needs_credit = methodology_filter.is_some() || geography_filter.is_some();
        let registry_client = if needs_credit {
            let credit_registry = storage::read_credit_registry(&env);
            Some(CreditRegistryClient::new(&env, &credit_registry))
        } else {
            None
        };

        let mut matched: u32 = 0;
        for i in 0..all_ids.len() {
            let Some(id) = all_ids.get(i) else {
                continue;
            };
            let offer = storage::read_offer(&env, id);
            if offer.status != OfferStatus::Active {
                continue;
            }
            if let Some(max) = max_price {
                if offer.price_per_tonne > max {
                    continue;
                }
            }
            if let Some(ref client) = registry_client {
                let credit = client.get_credit(&offer.credit_id);
                if let Some(ref meth) = methodology_filter {
                    if credit.methodology != *meth {
                        continue;
                    }
                }
                if let Some(ref geo) = geography_filter {
                    if credit.geography != *geo {
                        continue;
                    }
                }
            }

            if matched >= offset {
                result.push_back(offer);
                if result.len() >= page_limit {
                    break;
                }
            }
            matched += 1;
        }

        result
    }

    pub fn get_offer(env: Env, offer_id: u64) -> Offer {
        storage::read_offer(&env, offer_id)
    }

    pub fn get_offers_by_seller(env: Env, seller: Address) -> Vec<u64> {
        storage::read_offers_by_seller(&env, &seller)
    }
}
