#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
    String, Vec,
};

const TTL_THRESHOLD: u32 = 100_000;
const TTL_EXTEND_TO: u32 = 500_000;
const SECONDS_PER_DAY: u64 = 86_400;
const MAX_FEE_BPS: u32 = 1_000;

pub const MANDATE_PENDING: u32 = 0;
pub const MANDATE_ACTIVE: u32 = 1;
pub const MANDATE_PAUSED: u32 = 2;
pub const MANDATE_REVOKED: u32 = 3;
pub const MANDATE_COMPLETED: u32 = 4;

pub const AGENT_ACTIVE: u32 = 1;
pub const AGENT_REVOKED: u32 = 2;

pub const TYPE_ONE_TIME: u32 = 0;
pub const TYPE_FIXED: u32 = 1;
pub const TYPE_VARIABLE: u32 = 2;
pub const TYPE_AGENT: u32 = 3;
pub const TYPE_CONDITIONAL: u32 = 4;

pub const SOURCE_CHECKOUT: u32 = 0;
pub const SOURCE_RENEWAL: u32 = 1;
pub const SOURCE_AGENT: u32 = 2;
pub const SOURCE_PLAYGROUND: u32 = 3;

pub const SETTLEMENT_BATCH: u32 = 0;
pub const SETTLEMENT_CLAIM: u32 = 1;
pub const SETTLEMENT_SETTLED: u32 = 1;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum MandateError {
    Unauthorized = 1,
    MerchantNotFound = 2,
    MerchantInactive = 3,
    MandateNotFound = 4,
    MandateNotActivated = 5,
    MandatePaused = 6,
    MandateRevoked = 7,
    MandateExpired = 8,
    MandateCompleted = 9,
    InvalidAmount = 10,
    OverPerChargeLimit = 11,
    ExactAmountMismatch = 12,
    RenewalApprovalRequired = 13,
    TotalCapExceeded = 14,
    MaxChargesReached = 15,
    DuplicateInvoice = 16,
    PriceIncreaseRequiresApproval = 17,
    BillingPeriodCharged = 18,
    InsufficientFunds = 19,
    AgentNotFound = 20,
    AgentRevoked = 21,
    AgentExpired = 22,
    AgentMerchantNotAllowed = 23,
    AgentCategoryNotAllowed = 24,
    AgentBudgetExceeded = 25,
    AgentPerTransactionLimit = 26,
    AgentApprovalRequired = 27,
    AlreadyExists = 28,
    InvalidState = 29,
    SettlementNothingDue = 30,
    InvalidConfig = 31,
    FeeTooHigh = 32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Token,
    Admin,
    FeeBps,
    PlatformFees,
    Reserved,
    TotalCustomerAvailable,
    TotalMerchantEntitlements,
    MerchantIndex,
    MandateIndex,
    ChargeIndex,
    AgentIndex,
    SettlementIndex,
    Merchant(String),
    Mandate(String),
    MandateByCode(String),
    Charge(String),
    Agent(String),
    Vault(Address),
    MerchantBalance(String),
    Invoice(String, String),
    AgentApproval(String, String),
    Settlement(String),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantRecord {
    pub id: String,
    pub caller: Address,
    pub payout: Address,
    pub name: String,
    pub category: String,
    pub active: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultRecord {
    pub available: i128,
    pub lifetime_deposited: i128,
    pub lifetime_withdrawn: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MandateRecord {
    pub id: String,
    pub code: String,
    pub customer: Address,
    pub merchant_id: String,
    pub payment_type: u32,
    pub max_amount: i128,
    pub exact_amount: Option<i128>,
    pub interval_days: u32,
    pub next_charge_at: u64,
    pub expires_at: u64,
    pub status: u32,
    pub auto_renew: bool,
    pub require_renewal_approval: bool,
    pub total_spent: i128,
    pub total_cap: Option<i128>,
    pub max_charges: Option<u32>,
    pub charges_count: u32,
    pub allow_price_increase: bool,
    pub last_charge_amount: i128,
    pub last_charge_at: u64,
    pub last_charge_period: u32,
    pub billing_day: u32,
    pub agent_id: Option<String>,
    pub created_at: u64,
    pub account_ref: String,
    pub description: String,
    pub renewal_approved: bool,
    pub renewal_approved_amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MandateInput {
    pub id: String,
    pub code: String,
    pub merchant_id: String,
    pub payment_type: u32,
    pub max_amount: i128,
    pub exact_amount: Option<i128>,
    pub interval_days: u32,
    pub next_charge_at: u64,
    pub expires_at: u64,
    pub auto_renew: bool,
    pub require_renewal_approval: bool,
    pub billing_day: u32,
    pub total_cap: Option<i128>,
    pub max_charges: Option<u32>,
    pub allow_price_increase: bool,
    pub agent_id: Option<String>,
    pub description: String,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChargeRecord {
    pub id: String,
    pub mandate_id: String,
    pub merchant_id: String,
    pub customer: Address,
    pub amount: i128,
    pub fee: i128,
    pub net_amount: i128,
    pub invoice_id: String,
    pub billing_period: u32,
    pub settled: bool,
    pub settlement_batch: String,
    pub timestamp: u64,
    pub source: u32,
    pub description: String,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentRecord {
    pub id: String,
    pub owner: Address,
    pub name: String,
    pub role: String,
    pub description: String,
    pub public_key: String,
    pub status: u32,
    pub monthly_budget: i128,
    pub per_transaction: i128,
    pub approval_threshold: i128,
    pub spent: i128,
    pub budget_period: u32,
    pub allowlist: Vec<String>,
    pub categories: Vec<String>,
    pub expires_at: u64,
    pub child_mandate_ids: Vec<String>,
    pub last_active: u64,
    pub created_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChildMandateInput {
    pub id: String,
    pub code: String,
    pub merchant_id: String,
    pub max_amount: i128,
    pub description: String,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentInput {
    pub id: String,
    pub name: String,
    pub role: String,
    pub description: String,
    pub public_key: String,
    pub monthly_budget: i128,
    pub per_transaction: i128,
    pub approval_threshold: i128,
    pub allowlist: Vec<String>,
    pub categories: Vec<String>,
    pub expires_at: u64,
    pub children: Vec<ChildMandateInput>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentApprovalRecord {
    pub agent_id: String,
    pub invoice_id: String,
    pub amount: i128,
    pub approved_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutRecord {
    pub merchant_id: String,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SettlementRecord {
    pub id: String,
    pub batch_no: String,
    pub kind: u32,
    pub status: u32,
    pub charge_ids: Vec<String>,
    pub merchant_ids: Vec<String>,
    pub payouts: Vec<PayoutRecord>,
    pub gross: i128,
    pub paid: i128,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InvariantRecord {
    pub token_balance: i128,
    pub liabilities: i128,
    pub customer_available: i128,
    pub merchant_entitlements: i128,
    pub platform_fees: i128,
    pub reserved: i128,
    pub balanced: bool,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MerchantRegistered {
    #[topic]
    pub merchant: Address,
    pub merchant_id: String,
    pub payout: Address,
    pub name: String,
    pub category: String,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MandateCreated {
    #[topic]
    pub customer: Address,
    pub mandate_id: String,
    pub merchant_id: String,
    pub code: String,
    pub max_amount: i128,
    pub interval_days: u32,
    pub expires_at: u64,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MandateStatusChanged {
    #[topic]
    pub customer: Address,
    pub mandate_id: String,
    pub status: u32,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChargeConfirmed {
    #[topic]
    pub merchant: Address,
    pub charge_id: String,
    pub mandate_id: String,
    pub invoice_id: String,
    pub amount: i128,
    pub fee: i128,
    pub billing_period: u32,
    pub source: u32,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultMovement {
    #[topic]
    pub customer: Address,
    pub deposited: bool,
    pub amount: i128,
    pub balance_after: i128,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentCreated {
    #[topic]
    pub owner: Address,
    pub agent_id: String,
    pub monthly_budget: i128,
    pub child_count: u32,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AgentRevoked {
    #[topic]
    pub owner: Address,
    pub agent_id: String,
}

#[contractevent(data_format = "vec")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SettlementCompleted {
    #[topic]
    pub caller: Address,
    pub settlement_id: String,
    pub kind: u32,
    pub gross: i128,
    pub payout_count: u32,
}

#[contract]
pub struct MandateContract;

fn bump_instance(e: &Env) {
    e.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn put_persistent<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(
    e: &Env,
    key: &DataKey,
    value: &T,
) {
    bump_instance(e);
    e.storage().persistent().set(key, value);
    e.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn token_client(e: &Env) -> token::Client<'_> {
    let token: Address = e.storage().instance().get(&DataKey::Token).unwrap();
    token::Client::new(e, &token)
}

fn add_instance_i128(e: &Env, key: DataKey, delta: i128) {
    let current: i128 = e.storage().instance().get(&key).unwrap_or(0);
    e.storage().instance().set(&key, &(current + delta));
    bump_instance(e);
}

fn instance_i128(e: &Env, key: DataKey) -> i128 {
    e.storage().instance().get(&key).unwrap_or(0)
}

fn load_merchant(e: &Env, id: &String) -> Result<MerchantRecord, MandateError> {
    e.storage()
        .persistent()
        .get(&DataKey::Merchant(id.clone()))
        .ok_or(MandateError::MerchantNotFound)
}

fn load_mandate(e: &Env, id: &String) -> Result<MandateRecord, MandateError> {
    e.storage()
        .persistent()
        .get(&DataKey::Mandate(id.clone()))
        .ok_or(MandateError::MandateNotFound)
}

fn save_mandate(e: &Env, mandate: &MandateRecord) {
    put_persistent(e, &DataKey::Mandate(mandate.id.clone()), mandate);
    put_persistent(e, &DataKey::MandateByCode(mandate.code.clone()), &mandate.id);
}

fn load_agent(e: &Env, id: &String) -> Result<AgentRecord, MandateError> {
    e.storage()
        .persistent()
        .get(&DataKey::Agent(id.clone()))
        .ok_or(MandateError::AgentNotFound)
}

fn push_string(e: &Env, key: DataKey, value: String) {
    let mut items: Vec<String> = e.storage().persistent().get(&key).unwrap_or(Vec::new(e));
    items.push_back(value);
    put_persistent(e, &key, &items);
}

fn contains_string(items: &Vec<String>, value: &String) -> bool {
    for index in 0..items.len() {
        if items.get(index).unwrap() == *value {
            return true;
        }
    }
    false
}

fn non_empty(value: &String) -> bool {
    value.len() > 0
}

fn civil_from_days(days_since_epoch: i64) -> (i64, u32, u32) {
    let z = days_since_epoch + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let year = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    (if month <= 2 { year + 1 } else { year }, month as u32, day as u32)
}

fn period_for_timestamp(timestamp: u64, interval_days: u32) -> u32 {
    if interval_days == 0 {
        return 0;
    }
    let days = (timestamp / SECONDS_PER_DAY) as i64;
    let (year, month, _) = civil_from_days(days);
    if interval_days >= 180 {
        year as u32
    } else {
        (year as u32) * 100 + month
    }
}

fn validate_mandate_input(
    e: &Env,
    customer: &Address,
    input: &MandateInput,
    now: u64,
) -> Result<(), MandateError> {
    if !non_empty(&input.id) || !non_empty(&input.code) || !non_empty(&input.merchant_id) {
        return Err(MandateError::InvalidConfig);
    }
    if input.max_amount <= 0 || input.expires_at <= now {
        return Err(MandateError::InvalidAmount);
    }
    if let Some(exact) = input.exact_amount {
        if exact <= 0 || exact > input.max_amount {
            return Err(MandateError::ExactAmountMismatch);
        }
    }
    if input.interval_days == 0
        && input.payment_type != TYPE_ONE_TIME
        && input.payment_type != TYPE_AGENT
    {
        return Err(MandateError::InvalidConfig);
    }
    if let Some(cap) = input.total_cap {
        if cap < input.max_amount {
            return Err(MandateError::InvalidConfig);
        }
    }
    if let Some(max_charges) = input.max_charges {
        if max_charges == 0 {
            return Err(MandateError::InvalidConfig);
        }
    }
    if let Some(agent_id) = &input.agent_id {
        let agent = load_agent(e, agent_id)?;
        if agent.owner != *customer || agent.status != AGENT_ACTIVE || agent.expires_at <= now {
            return Err(MandateError::AgentRevoked);
        }
    }
    Ok(())
}

fn reserve_next_charge(next_charge_at: u64, now: u64, interval_days: u32) -> u64 {
    if interval_days == 0 {
        return next_charge_at;
    }
    let step = interval_days as u64 * SECONDS_PER_DAY;
    let mut next = next_charge_at;
    if next <= now {
        next = now + step;
    }
    let mut guard = 0u32;
    while next <= now && guard < 480 {
        next += step;
        guard += 1;
    }
    next
}

fn mark_charges_settled(
    e: &Env,
    merchant_ids: &Vec<String>,
    batch_no: &String,
) -> Vec<String> {
    let charge_ids: Vec<String> = e
        .storage()
        .persistent()
        .get(&DataKey::ChargeIndex)
        .unwrap_or(Vec::new(e));
    let mut settled_ids = Vec::new(e);
    for index in 0..charge_ids.len() {
        let charge_id = charge_ids.get(index).unwrap();
        let mut charge: ChargeRecord = e
            .storage()
            .persistent()
            .get(&DataKey::Charge(charge_id.clone()))
            .unwrap();
        if !charge.settled && contains_string(merchant_ids, &charge.merchant_id) {
            charge.settled = true;
            charge.settlement_batch = batch_no.clone();
            put_persistent(e, &DataKey::Charge(charge.id.clone()), &charge);
            settled_ids.push_back(charge.id);
        }
    }
    settled_ids
}

fn save_settlement(e: &Env, settlement: &SettlementRecord) {
    put_persistent(
        e,
        &DataKey::Settlement(settlement.id.clone()),
        settlement,
    );
    push_string(e, DataKey::SettlementIndex, settlement.id.clone());
}

#[contractimpl]
impl MandateContract {
    pub fn __constructor(e: Env, admin: Address, token: Address) {
        bump_instance(&e);
        e.storage().instance().set(&DataKey::Admin, &admin);
        e.storage().instance().set(&DataKey::Token, &token);
        e.storage().instance().set(&DataKey::FeeBps, &0u32);
        e.storage().instance().set(&DataKey::PlatformFees, &0i128);
        e.storage().instance().set(&DataKey::Reserved, &0i128);
        e.storage()
            .instance()
            .set(&DataKey::TotalCustomerAvailable, &0i128);
        e.storage()
            .instance()
            .set(&DataKey::TotalMerchantEntitlements, &0i128);
    }

    pub fn token(e: Env) -> Address {
        e.storage().instance().get(&DataKey::Token).unwrap()
    }

    pub fn admin(e: Env) -> Address {
        e.storage().instance().get(&DataKey::Admin).unwrap()
    }

    pub fn set_fee_bps(e: Env, admin: Address, fee_bps: u32) -> Result<(), MandateError> {
        admin.require_auth();
        let stored_admin: Address = e.storage().instance().get(&DataKey::Admin).unwrap();
        if admin != stored_admin {
            return Err(MandateError::Unauthorized);
        }
        if fee_bps > MAX_FEE_BPS {
            return Err(MandateError::FeeTooHigh);
        }
        e.storage().instance().set(&DataKey::FeeBps, &fee_bps);
        bump_instance(&e);
        Ok(())
    }

    pub fn fee_bps(e: Env) -> u32 {
        e.storage().instance().get(&DataKey::FeeBps).unwrap_or(0)
    }

    pub fn register_merchant(
        e: Env,
        merchant: Address,
        id: String,
        name: String,
        category: String,
        payout: Address,
    ) -> Result<(), MandateError> {
        merchant.require_auth();
        if !non_empty(&id) || !non_empty(&name) || !non_empty(&category) {
            return Err(MandateError::InvalidConfig);
        }
        let existing: Option<MerchantRecord> = e
            .storage()
            .persistent()
            .get(&DataKey::Merchant(id.clone()));
        if let Some(record) = existing {
            if record.caller != merchant {
                return Err(MandateError::Unauthorized);
            }
        } else {
            push_string(&e, DataKey::MerchantIndex, id.clone());
        }
        let record = MerchantRecord {
            id: id.clone(),
            caller: merchant.clone(),
            payout: payout.clone(),
            name: name.clone(),
            category: category.clone(),
            active: true,
        };
        put_persistent(&e, &DataKey::Merchant(id.clone()), &record);
        MerchantRegistered {
            merchant,
            merchant_id: id,
            payout,
            name,
            category,
        }
        .publish(&e);
        Ok(())
    }

    pub fn set_merchant_active(
        e: Env,
        merchant: Address,
        id: String,
        active: bool,
    ) -> Result<(), MandateError> {
        merchant.require_auth();
        let mut record = load_merchant(&e, &id)?;
        if record.caller != merchant {
            return Err(MandateError::Unauthorized);
        }
        record.active = active;
        put_persistent(&e, &DataKey::Merchant(id), &record);
        Ok(())
    }

    pub fn merchant(e: Env, id: String) -> Option<MerchantRecord> {
        e.storage().persistent().get(&DataKey::Merchant(id))
    }

    pub fn merchants(e: Env) -> Vec<MerchantRecord> {
        let ids: Vec<String> = e
            .storage()
            .persistent()
            .get(&DataKey::MerchantIndex)
            .unwrap_or(Vec::new(&e));
        let mut records = Vec::new(&e);
        for index in 0..ids.len() {
            let id = ids.get(index).unwrap();
            if let Some(record) = e.storage().persistent().get(&DataKey::Merchant(id)) {
                records.push_back(record);
            }
        }
        records
    }

    pub fn deposit(e: Env, customer: Address, amount: i128) -> Result<(), MandateError> {
        customer.require_auth();
        if amount <= 0 {
            return Err(MandateError::InvalidAmount);
        }
        token_client(&e).transfer(&customer, &e.current_contract_address(), &amount);
        let mut vault: VaultRecord = e
            .storage()
            .persistent()
            .get(&DataKey::Vault(customer.clone()))
            .unwrap_or(VaultRecord {
                available: 0,
                lifetime_deposited: 0,
                lifetime_withdrawn: 0,
            });
        vault.available += amount;
        vault.lifetime_deposited += amount;
        let balance_after = vault.available;
        put_persistent(&e, &DataKey::Vault(customer.clone()), &vault);
        add_instance_i128(&e, DataKey::TotalCustomerAvailable, amount);
        VaultMovement {
            customer,
            deposited: true,
            amount,
            balance_after,
        }
        .publish(&e);
        Ok(())
    }

    pub fn withdraw(e: Env, customer: Address, amount: i128) -> Result<(), MandateError> {
        customer.require_auth();
        if amount <= 0 {
            return Err(MandateError::InvalidAmount);
        }
        let mut vault: VaultRecord = e
            .storage()
            .persistent()
            .get(&DataKey::Vault(customer.clone()))
            .unwrap_or(VaultRecord {
                available: 0,
                lifetime_deposited: 0,
                lifetime_withdrawn: 0,
            });
        if vault.available < amount {
            return Err(MandateError::InsufficientFunds);
        }
        vault.available -= amount;
        vault.lifetime_withdrawn += amount;
        let balance_after = vault.available;
        put_persistent(&e, &DataKey::Vault(customer.clone()), &vault);
        add_instance_i128(&e, DataKey::TotalCustomerAvailable, -amount);
        token_client(&e).transfer(&e.current_contract_address(), &customer, &amount);
        VaultMovement {
            customer,
            deposited: false,
            amount,
            balance_after,
        }
        .publish(&e);
        Ok(())
    }

    pub fn vault(e: Env, customer: Address) -> VaultRecord {
        e.storage()
            .persistent()
            .get(&DataKey::Vault(customer))
            .unwrap_or(VaultRecord {
                available: 0,
                lifetime_deposited: 0,
                lifetime_withdrawn: 0,
            })
    }

    pub fn get_balance(e: Env, customer: Address) -> i128 {
        Self::vault(e, customer).available
    }

    pub fn create_mandate(
        e: Env,
        customer: Address,
        input: MandateInput,
    ) -> Result<MandateRecord, MandateError> {
        customer.require_auth();
        let now = e.ledger().timestamp();
        validate_mandate_input(&e, &customer, &input, now)?;
        let merchant = load_merchant(&e, &input.merchant_id)?;
        if !merchant.active {
            return Err(MandateError::MerchantInactive);
        }
        if e.storage()
            .persistent()
            .has(&DataKey::Mandate(input.id.clone()))
            || e.storage()
                .persistent()
                .has(&DataKey::MandateByCode(input.code.clone()))
        {
            return Err(MandateError::AlreadyExists);
        }
        let mandate = MandateRecord {
            id: input.id.clone(),
            code: input.code.clone(),
            customer: customer.clone(),
            merchant_id: input.merchant_id.clone(),
            payment_type: input.payment_type,
            max_amount: input.max_amount,
            exact_amount: input.exact_amount,
            interval_days: input.interval_days,
            next_charge_at: input.next_charge_at.max(now),
            expires_at: input.expires_at,
            status: MANDATE_PENDING,
            auto_renew: input.auto_renew,
            require_renewal_approval: input.require_renewal_approval,
            total_spent: 0,
            total_cap: input.total_cap,
            max_charges: input.max_charges,
            charges_count: 0,
            allow_price_increase: input.allow_price_increase,
            last_charge_amount: 0,
            last_charge_at: 0,
            last_charge_period: 0,
            billing_day: input.billing_day,
            agent_id: input.agent_id.clone(),
            created_at: now,
            account_ref: String::from_str(&e, ""),
            description: input.description.clone(),
            renewal_approved: false,
            renewal_approved_amount: 0,
        };
        save_mandate(&e, &mandate);
        push_string(&e, DataKey::MandateIndex, mandate.id.clone());
        MandateCreated {
            customer,
            mandate_id: mandate.id.clone(),
            merchant_id: mandate.merchant_id.clone(),
            code: mandate.code.clone(),
            max_amount: mandate.max_amount,
            interval_days: mandate.interval_days,
            expires_at: mandate.expires_at,
        }
        .publish(&e);
        Ok(mandate)
    }

    pub fn activate_mandate(
        e: Env,
        customer: Address,
        mandate_id: String,
        account_ref: String,
        next_charge_at: u64,
    ) -> Result<MandateRecord, MandateError> {
        customer.require_auth();
        let now = e.ledger().timestamp();
        let mut mandate = load_mandate(&e, &mandate_id)?;
        if mandate.customer != customer {
            return Err(MandateError::Unauthorized);
        }
        if mandate.status == MANDATE_ACTIVE {
            return Ok(mandate);
        }
        if mandate.status != MANDATE_PENDING {
            return Err(MandateError::InvalidState);
        }
        if mandate.expires_at <= now {
            return Err(MandateError::MandateExpired);
        }
        mandate.status = MANDATE_ACTIVE;
        mandate.account_ref = account_ref;
        mandate.next_charge_at = if mandate.interval_days == 0 {
            now
        } else {
            next_charge_at.max(now)
        };
        save_mandate(&e, &mandate);
        MandateStatusChanged {
            customer,
            mandate_id,
            status: MANDATE_ACTIVE,
        }
        .publish(&e);
        Ok(mandate)
    }

    pub fn update_mandate(
        e: Env,
        customer: Address,
        mandate_id: String,
        max_amount: i128,
        exact_amount: Option<i128>,
        expires_at: u64,
        auto_renew: bool,
    ) -> Result<MandateRecord, MandateError> {
        customer.require_auth();
        let now = e.ledger().timestamp();
        let mut mandate = load_mandate(&e, &mandate_id)?;
        if mandate.customer != customer {
            return Err(MandateError::Unauthorized);
        }
        if mandate.status == MANDATE_REVOKED || mandate.status == MANDATE_COMPLETED {
            return Err(MandateError::InvalidState);
        }
        if max_amount <= 0 || expires_at <= now {
            return Err(MandateError::InvalidAmount);
        }
        if let Some(exact) = exact_amount {
            if exact <= 0 || exact > max_amount {
                return Err(MandateError::ExactAmountMismatch);
            }
        }
        if let Some(cap) = mandate.total_cap {
            if max_amount > cap {
                return Err(MandateError::InvalidConfig);
            }
        }
        mandate.max_amount = max_amount;
        mandate.exact_amount = exact_amount;
        mandate.expires_at = expires_at;
        mandate.auto_renew = auto_renew;
        save_mandate(&e, &mandate);
        Ok(mandate)
    }

    pub fn approve_renewal(
        e: Env,
        customer: Address,
        mandate_id: String,
        approved_amount: i128,
    ) -> Result<MandateRecord, MandateError> {
        customer.require_auth();
        let now = e.ledger().timestamp();
        let mut mandate = load_mandate(&e, &mandate_id)?;
        if mandate.customer != customer {
            return Err(MandateError::Unauthorized);
        }
        if mandate.status != MANDATE_ACTIVE {
            return Err(MandateError::InvalidState);
        }
        if mandate.expires_at <= now {
            return Err(MandateError::MandateExpired);
        }
        if approved_amount <= 0 || approved_amount > mandate.max_amount {
            return Err(MandateError::OverPerChargeLimit);
        }
        if let Some(exact) = mandate.exact_amount {
            if approved_amount != exact {
                return Err(MandateError::ExactAmountMismatch);
            }
        }
        mandate.renewal_approved = true;
        mandate.renewal_approved_amount = approved_amount;
        save_mandate(&e, &mandate);
        Ok(mandate)
    }

    pub fn pause_mandate(
        e: Env,
        customer: Address,
        mandate_id: String,
    ) -> Result<MandateRecord, MandateError> {
        customer.require_auth();
        let mut mandate = load_mandate(&e, &mandate_id)?;
        if mandate.customer != customer {
            return Err(MandateError::Unauthorized);
        }
        if mandate.status != MANDATE_ACTIVE {
            return Err(MandateError::InvalidState);
        }
        mandate.status = MANDATE_PAUSED;
        save_mandate(&e, &mandate);
        MandateStatusChanged {
            customer,
            mandate_id,
            status: MANDATE_PAUSED,
        }
        .publish(&e);
        Ok(mandate)
    }

    pub fn resume_mandate(
        e: Env,
        customer: Address,
        mandate_id: String,
    ) -> Result<MandateRecord, MandateError> {
        customer.require_auth();
        let now = e.ledger().timestamp();
        let mut mandate = load_mandate(&e, &mandate_id)?;
        if mandate.customer != customer {
            return Err(MandateError::Unauthorized);
        }
        if mandate.status != MANDATE_PAUSED {
            return Err(MandateError::InvalidState);
        }
        if mandate.expires_at <= now {
            return Err(MandateError::MandateExpired);
        }
        mandate.status = MANDATE_ACTIVE;
        save_mandate(&e, &mandate);
        MandateStatusChanged {
            customer,
            mandate_id,
            status: MANDATE_ACTIVE,
        }
        .publish(&e);
        Ok(mandate)
    }

    pub fn revoke_mandate(
        e: Env,
        customer: Address,
        mandate_id: String,
    ) -> Result<MandateRecord, MandateError> {
        customer.require_auth();
        let mut mandate = load_mandate(&e, &mandate_id)?;
        if mandate.customer != customer {
            return Err(MandateError::Unauthorized);
        }
        mandate.status = MANDATE_REVOKED;
        mandate.renewal_approved = false;
        mandate.renewal_approved_amount = 0;
        save_mandate(&e, &mandate);
        MandateStatusChanged {
            customer,
            mandate_id,
            status: MANDATE_REVOKED,
        }
        .publish(&e);
        Ok(mandate)
    }

    pub fn get_mandate(e: Env, mandate_id: String) -> Option<MandateRecord> {
        e.storage().persistent().get(&DataKey::Mandate(mandate_id))
    }

    pub fn get_mandate_by_code(e: Env, code: String) -> Option<MandateRecord> {
        let id: Option<String> = e
            .storage()
            .persistent()
            .get(&DataKey::MandateByCode(code));
        match id {
            Some(mandate_id) => e.storage().persistent().get(&DataKey::Mandate(mandate_id)),
            None => None,
        }
    }

    pub fn mandates(e: Env) -> Vec<MandateRecord> {
        let ids: Vec<String> = e
            .storage()
            .persistent()
            .get(&DataKey::MandateIndex)
            .unwrap_or(Vec::new(&e));
        let mut records = Vec::new(&e);
        for index in 0..ids.len() {
            let id = ids.get(index).unwrap();
            if let Some(record) = e.storage().persistent().get(&DataKey::Mandate(id)) {
                records.push_back(record);
            }
        }
        records
    }

    pub fn charge(
        e: Env,
        caller: Address,
        charge_id: String,
        mandate_id: String,
        amount: i128,
        invoice_id: String,
        source: u32,
        description: String,
    ) -> Result<ChargeRecord, MandateError> {
        caller.require_auth();
        if !non_empty(&charge_id) || !non_empty(&invoice_id) {
            return Err(MandateError::InvalidConfig);
        }
        if e.storage()
            .persistent()
            .has(&DataKey::Charge(charge_id.clone()))
        {
            return Err(MandateError::AlreadyExists);
        }
        let now = e.ledger().timestamp();
        let mut mandate = load_mandate(&e, &mandate_id)?;
        let merchant = load_merchant(&e, &mandate.merchant_id)?;
        if !merchant.active {
            return Err(MandateError::MerchantInactive);
        }
        if merchant.caller != caller {
            return Err(MandateError::Unauthorized);
        }
        if mandate.status == MANDATE_PENDING {
            return Err(MandateError::MandateNotActivated);
        }
        if mandate.status == MANDATE_PAUSED {
            return Err(MandateError::MandatePaused);
        }
        if mandate.status == MANDATE_REVOKED {
            return Err(MandateError::MandateRevoked);
        }
        if mandate.status == MANDATE_COMPLETED {
            return Err(MandateError::MandateCompleted);
        }
        if mandate.expires_at <= now {
            return Err(MandateError::MandateExpired);
        }
        if amount <= 0 {
            return Err(MandateError::InvalidAmount);
        }
        if amount > mandate.max_amount {
            return Err(MandateError::OverPerChargeLimit);
        }
        if let Some(exact) = mandate.exact_amount {
            if amount != exact {
                return Err(MandateError::ExactAmountMismatch);
            }
        }
        if let Some(cap) = mandate.total_cap {
            if mandate.total_spent + amount > cap {
                return Err(MandateError::TotalCapExceeded);
            }
        }
        if let Some(max_charges) = mandate.max_charges {
            if mandate.charges_count >= max_charges {
                return Err(MandateError::MaxChargesReached);
            }
        }
        if e.storage()
            .persistent()
            .has(&DataKey::Invoice(merchant.id.clone(), invoice_id.clone()))
        {
            return Err(MandateError::DuplicateInvoice);
        }

        let recurring_renewal_requires_approval = mandate.interval_days > 0
            && mandate.last_charge_at > 0
            && (mandate.require_renewal_approval || !mandate.auto_renew);
        if recurring_renewal_requires_approval && !mandate.renewal_approved {
            return Err(MandateError::RenewalApprovalRequired);
        }
        let price_increase_requires_approval = !mandate.allow_price_increase
            && mandate.last_charge_amount > 0
            && amount > mandate.last_charge_amount;
        if price_increase_requires_approval
            && !(mandate.renewal_approved && mandate.renewal_approved_amount >= amount)
        {
            return Err(MandateError::PriceIncreaseRequiresApproval);
        }

        let billing_period = period_for_timestamp(now, mandate.interval_days);
        if mandate.payment_type != TYPE_AGENT
            && mandate.interval_days > 0
            && mandate.last_charge_period == billing_period
        {
            return Err(MandateError::BillingPeriodCharged);
        }

        let mut vault: VaultRecord = e
            .storage()
            .persistent()
            .get(&DataKey::Vault(mandate.customer.clone()))
            .unwrap_or(VaultRecord {
                available: 0,
                lifetime_deposited: 0,
                lifetime_withdrawn: 0,
            });
        if vault.available < amount {
            return Err(MandateError::InsufficientFunds);
        }

        if let Some(agent_id) = &mandate.agent_id {
            let mut agent = load_agent(&e, agent_id)?;
            if agent.status != AGENT_ACTIVE {
                return Err(MandateError::AgentRevoked);
            }
            if agent.expires_at <= now {
                return Err(MandateError::AgentExpired);
            }
            if !contains_string(&agent.allowlist, &merchant.id) {
                return Err(MandateError::AgentMerchantNotAllowed);
            }
            if !contains_string(&agent.categories, &merchant.category) {
                return Err(MandateError::AgentCategoryNotAllowed);
            }
            let month_period = period_for_timestamp(now, 30);
            if agent.budget_period != month_period {
                agent.spent = 0;
                agent.budget_period = month_period;
            }
            if agent.spent + amount > agent.monthly_budget {
                return Err(MandateError::AgentBudgetExceeded);
            }
            if amount > agent.per_transaction {
                return Err(MandateError::AgentPerTransactionLimit);
            }
            if amount > agent.approval_threshold {
                let approval_key = DataKey::AgentApproval(agent_id.clone(), invoice_id.clone());
                let approval: Option<AgentApprovalRecord> =
                    e.storage().persistent().get(&approval_key);
                match approval {
                    Some(record) if record.amount >= amount => {
                        e.storage().persistent().remove(&approval_key);
                    }
                    _ => return Err(MandateError::AgentApprovalRequired),
                }
            }
            agent.spent += amount;
            agent.last_active = now;
            put_persistent(&e, &DataKey::Agent(agent_id.clone()), &agent);
        }

        let fee_bps: u32 = e.storage().instance().get(&DataKey::FeeBps).unwrap_or(0);
        let fee = (amount * fee_bps as i128) / 10_000i128;
        let net_amount = amount - fee;

        vault.available -= amount;
        put_persistent(&e, &DataKey::Vault(mandate.customer.clone()), &vault);
        add_instance_i128(&e, DataKey::TotalCustomerAvailable, -amount);

        let mut merchant_balance: i128 = e
            .storage()
            .persistent()
            .get(&DataKey::MerchantBalance(merchant.id.clone()))
            .unwrap_or(0);
        merchant_balance += net_amount;
        put_persistent(
            &e,
            &DataKey::MerchantBalance(merchant.id.clone()),
            &merchant_balance,
        );
        add_instance_i128(&e, DataKey::TotalMerchantEntitlements, net_amount);
        if fee > 0 {
            add_instance_i128(&e, DataKey::PlatformFees, fee);
        }

        put_persistent(
            &e,
            &DataKey::Invoice(merchant.id.clone(), invoice_id.clone()),
            &true,
        );

        mandate.total_spent += amount;
        mandate.charges_count += 1;
        mandate.last_charge_amount = amount;
        mandate.last_charge_at = now;
        mandate.last_charge_period = billing_period;
        mandate.renewal_approved = false;
        mandate.renewal_approved_amount = 0;
        if mandate.payment_type == TYPE_ONE_TIME {
            mandate.status = MANDATE_COMPLETED;
        } else if mandate.interval_days > 0 {
            mandate.next_charge_at = reserve_next_charge(
                mandate.next_charge_at,
                now,
                mandate.interval_days,
            );
        }
        save_mandate(&e, &mandate);

        let charge = ChargeRecord {
            id: charge_id.clone(),
            mandate_id: mandate.id.clone(),
            merchant_id: merchant.id.clone(),
            customer: mandate.customer.clone(),
            amount,
            fee,
            net_amount,
            invoice_id: invoice_id.clone(),
            billing_period,
            settled: false,
            settlement_batch: String::from_str(&e, ""),
            timestamp: now,
            source,
            description,
        };
        put_persistent(&e, &DataKey::Charge(charge_id.clone()), &charge);
        push_string(&e, DataKey::ChargeIndex, charge_id);
        ChargeConfirmed {
            merchant: merchant.caller,
            charge_id: charge.id.clone(),
            mandate_id: charge.mandate_id.clone(),
            invoice_id,
            amount,
            fee,
            billing_period,
            source,
        }
        .publish(&e);
        Ok(charge)
    }

    pub fn get_charge(e: Env, charge_id: String) -> Option<ChargeRecord> {
        e.storage().persistent().get(&DataKey::Charge(charge_id))
    }

    pub fn charges(e: Env) -> Vec<ChargeRecord> {
        let ids: Vec<String> = e
            .storage()
            .persistent()
            .get(&DataKey::ChargeIndex)
            .unwrap_or(Vec::new(&e));
        let mut records = Vec::new(&e);
        for index in 0..ids.len() {
            let id = ids.get(index).unwrap();
            if let Some(record) = e.storage().persistent().get(&DataKey::Charge(id)) {
                records.push_back(record);
            }
        }
        records
    }

    pub fn create_agent_budget(
        e: Env,
        owner: Address,
        input: AgentInput,
    ) -> Result<AgentRecord, MandateError> {
        owner.require_auth();
        let now = e.ledger().timestamp();
        if !non_empty(&input.id)
            || !non_empty(&input.name)
            || input.monthly_budget <= 0
            || input.per_transaction <= 0
            || input.per_transaction > input.monthly_budget
            || input.approval_threshold > input.per_transaction
            || input.expires_at <= now
        {
            return Err(MandateError::InvalidConfig);
        }
        if e.storage()
            .persistent()
            .has(&DataKey::Agent(input.id.clone()))
        {
            return Err(MandateError::AlreadyExists);
        }
        let mut agent = AgentRecord {
            id: input.id.clone(),
            owner: owner.clone(),
            name: input.name.clone(),
            role: input.role.clone(),
            description: input.description.clone(),
            public_key: input.public_key.clone(),
            status: AGENT_ACTIVE,
            monthly_budget: input.monthly_budget,
            per_transaction: input.per_transaction,
            approval_threshold: input.approval_threshold,
            spent: 0,
            budget_period: period_for_timestamp(now, 30),
            allowlist: input.allowlist.clone(),
            categories: input.categories.clone(),
            expires_at: input.expires_at,
            child_mandate_ids: Vec::new(&e),
            last_active: now,
            created_at: now,
        };
        for index in 0..input.children.len() {
            let child = input.children.get(index).unwrap();
            if !non_empty(&child.id) || !non_empty(&child.code) || child.max_amount <= 0 {
                return Err(MandateError::InvalidConfig);
            }
            if !contains_string(&input.allowlist, &child.merchant_id) {
                return Err(MandateError::AgentMerchantNotAllowed);
            }
            let merchant = load_merchant(&e, &child.merchant_id)?;
            if !merchant.active {
                return Err(MandateError::MerchantInactive);
            }
            if !contains_string(&input.categories, &merchant.category) {
                return Err(MandateError::AgentCategoryNotAllowed);
            }
            if e.storage()
                .persistent()
                .has(&DataKey::Mandate(child.id.clone()))
                || e.storage()
                    .persistent()
                    .has(&DataKey::MandateByCode(child.code.clone()))
            {
                return Err(MandateError::AlreadyExists);
            }
            let cap = if child.max_amount < input.monthly_budget {
                child.max_amount
            } else {
                input.monthly_budget
            };
            let mandate = MandateRecord {
                id: child.id.clone(),
                code: child.code.clone(),
                customer: owner.clone(),
                merchant_id: child.merchant_id.clone(),
                payment_type: TYPE_AGENT,
                max_amount: cap,
                exact_amount: None,
                interval_days: 0,
                next_charge_at: now,
                expires_at: input.expires_at,
                status: MANDATE_ACTIVE,
                auto_renew: false,
                require_renewal_approval: false,
                total_spent: 0,
                total_cap: None,
                max_charges: None,
                charges_count: 0,
                allow_price_increase: true,
                last_charge_amount: 0,
                last_charge_at: 0,
                last_charge_period: 0,
                billing_day: 0,
                agent_id: Some(input.id.clone()),
                created_at: now,
                account_ref: String::from_str(&e, ""),
                description: child.description.clone(),
                renewal_approved: false,
                renewal_approved_amount: 0,
            };
            save_mandate(&e, &mandate);
            push_string(&e, DataKey::MandateIndex, mandate.id.clone());
            agent.child_mandate_ids.push_back(mandate.id.clone());
            MandateCreated {
                customer: owner.clone(),
                mandate_id: mandate.id,
                merchant_id: mandate.merchant_id,
                code: mandate.code,
                max_amount: mandate.max_amount,
                interval_days: 0,
                expires_at: mandate.expires_at,
            }
            .publish(&e);
        }
        put_persistent(&e, &DataKey::Agent(agent.id.clone()), &agent);
        push_string(&e, DataKey::AgentIndex, agent.id.clone());
        AgentCreated {
            owner,
            agent_id: agent.id.clone(),
            monthly_budget: agent.monthly_budget,
            child_count: agent.child_mandate_ids.len(),
        }
        .publish(&e);
        Ok(agent)
    }

    pub fn approve_agent_purchase(
        e: Env,
        owner: Address,
        agent_id: String,
        invoice_id: String,
        amount: i128,
    ) -> Result<(), MandateError> {
        owner.require_auth();
        if !non_empty(&invoice_id) || amount <= 0 {
            return Err(MandateError::InvalidAmount);
        }
        let agent = load_agent(&e, &agent_id)?;
        if agent.owner != owner {
            return Err(MandateError::Unauthorized);
        }
        if agent.status != AGENT_ACTIVE {
            return Err(MandateError::AgentRevoked);
        }
        if agent.expires_at <= e.ledger().timestamp() {
            return Err(MandateError::AgentExpired);
        }
        if amount > agent.per_transaction {
            return Err(MandateError::AgentPerTransactionLimit);
        }
        if agent.spent + amount > agent.monthly_budget {
            return Err(MandateError::AgentBudgetExceeded);
        }
        let record = AgentApprovalRecord {
            agent_id: agent_id.clone(),
            invoice_id: invoice_id.clone(),
            amount,
            approved_at: e.ledger().timestamp(),
        };
        put_persistent(
            &e,
            &DataKey::AgentApproval(agent_id, invoice_id),
            &record,
        );
        Ok(())
    }

    pub fn revoke_agent(e: Env, owner: Address, agent_id: String) -> Result<(), MandateError> {
        owner.require_auth();
        let mut agent = load_agent(&e, &agent_id)?;
        if agent.owner != owner {
            return Err(MandateError::Unauthorized);
        }
        agent.status = AGENT_REVOKED;
        for index in 0..agent.child_mandate_ids.len() {
            let child_id = agent.child_mandate_ids.get(index).unwrap();
            if let Some(mut mandate) = e
                .storage()
                .persistent()
                .get::<_, MandateRecord>(&DataKey::Mandate(child_id))
            {
                mandate.status = MANDATE_REVOKED;
                save_mandate(&e, &mandate);
            }
        }
        put_persistent(&e, &DataKey::Agent(agent_id.clone()), &agent);
        AgentRevoked { owner, agent_id }.publish(&e);
        Ok(())
    }

    pub fn get_agent(e: Env, agent_id: String) -> Option<AgentRecord> {
        e.storage().persistent().get(&DataKey::Agent(agent_id))
    }

    pub fn agents(e: Env) -> Vec<AgentRecord> {
        let ids: Vec<String> = e
            .storage()
            .persistent()
            .get(&DataKey::AgentIndex)
            .unwrap_or(Vec::new(&e));
        let mut records = Vec::new(&e);
        for index in 0..ids.len() {
            let id = ids.get(index).unwrap();
            if let Some(record) = e.storage().persistent().get(&DataKey::Agent(id)) {
                records.push_back(record);
            }
        }
        records
    }

    pub fn get_merchant_balance(e: Env, merchant_id: String) -> i128 {
        e.storage()
            .persistent()
            .get(&DataKey::MerchantBalance(merchant_id))
            .unwrap_or(0)
    }

    pub fn settle_batch(
        e: Env,
        caller: Address,
        settlement_id: String,
        batch_no: String,
    ) -> Result<SettlementRecord, MandateError> {
        caller.require_auth();
        let stored_admin: Address = e.storage().instance().get(&DataKey::Admin).unwrap();
        if caller != stored_admin {
            return Err(MandateError::Unauthorized);
        }
        if !non_empty(&settlement_id) || !non_empty(&batch_no) {
            return Err(MandateError::InvalidConfig);
        }
        if e.storage()
            .persistent()
            .has(&DataKey::Settlement(settlement_id.clone()))
        {
            return Err(MandateError::AlreadyExists);
        }
        let merchant_ids: Vec<String> = e
            .storage()
            .persistent()
            .get(&DataKey::MerchantIndex)
            .unwrap_or(Vec::new(&e));
        let mut paid_merchants = Vec::new(&e);
        let mut payouts = Vec::new(&e);
        let mut gross = 0i128;
        for index in 0..merchant_ids.len() {
            let merchant_id = merchant_ids.get(index).unwrap();
            let balance: i128 = e
                .storage()
                .persistent()
                .get(&DataKey::MerchantBalance(merchant_id.clone()))
                .unwrap_or(0);
            if balance <= 0 {
                continue;
            }
            let merchant = load_merchant(&e, &merchant_id)?;
            token_client(&e).transfer(
                &e.current_contract_address(),
                &merchant.payout,
                &balance,
            );
            put_persistent(&e, &DataKey::MerchantBalance(merchant_id.clone()), &0i128);
            add_instance_i128(&e, DataKey::TotalMerchantEntitlements, -balance);
            payouts.push_back(PayoutRecord {
                merchant_id: merchant_id.clone(),
                amount: balance,
            });
            paid_merchants.push_back(merchant_id);
            gross += balance;
        }
        if gross == 0 {
            return Err(MandateError::SettlementNothingDue);
        }
        let charge_ids = mark_charges_settled(&e, &paid_merchants, &batch_no);
        let settlement = SettlementRecord {
            id: settlement_id.clone(),
            batch_no,
            kind: SETTLEMENT_BATCH,
            status: SETTLEMENT_SETTLED,
            charge_ids,
            merchant_ids: paid_merchants,
            payouts: payouts.clone(),
            gross,
            paid: gross,
            timestamp: e.ledger().timestamp(),
        };
        save_settlement(&e, &settlement);
        SettlementCompleted {
            caller,
            settlement_id,
            kind: SETTLEMENT_BATCH,
            gross,
            payout_count: payouts.len(),
        }
        .publish(&e);
        Ok(settlement)
    }

    pub fn claim(
        e: Env,
        caller: Address,
        merchant_id: String,
        settlement_id: String,
        batch_no: String,
    ) -> Result<SettlementRecord, MandateError> {
        caller.require_auth();
        if !non_empty(&settlement_id) || !non_empty(&batch_no) {
            return Err(MandateError::InvalidConfig);
        }
        if e.storage()
            .persistent()
            .has(&DataKey::Settlement(settlement_id.clone()))
        {
            return Err(MandateError::AlreadyExists);
        }
        let merchant = load_merchant(&e, &merchant_id)?;
        if merchant.caller != caller {
            return Err(MandateError::Unauthorized);
        }
        let balance: i128 = e
            .storage()
            .persistent()
            .get(&DataKey::MerchantBalance(merchant_id.clone()))
            .unwrap_or(0);
        if balance <= 0 {
            return Err(MandateError::SettlementNothingDue);
        }
        token_client(&e).transfer(
            &e.current_contract_address(),
            &merchant.payout,
            &balance,
        );
        put_persistent(&e, &DataKey::MerchantBalance(merchant_id.clone()), &0i128);
        add_instance_i128(&e, DataKey::TotalMerchantEntitlements, -balance);
        let mut merchant_ids = Vec::new(&e);
        merchant_ids.push_back(merchant_id.clone());
        let charge_ids = mark_charges_settled(&e, &merchant_ids, &batch_no);
        let mut payouts = Vec::new(&e);
        payouts.push_back(PayoutRecord {
            merchant_id,
            amount: balance,
        });
        let settlement = SettlementRecord {
            id: settlement_id.clone(),
            batch_no,
            kind: SETTLEMENT_CLAIM,
            status: SETTLEMENT_SETTLED,
            charge_ids,
            merchant_ids,
            payouts,
            gross: balance,
            paid: balance,
            timestamp: e.ledger().timestamp(),
        };
        save_settlement(&e, &settlement);
        SettlementCompleted {
            caller,
            settlement_id,
            kind: SETTLEMENT_CLAIM,
            gross: balance,
            payout_count: 1,
        }
        .publish(&e);
        Ok(settlement)
    }

    pub fn get_settlement(e: Env, settlement_id: String) -> Option<SettlementRecord> {
        e.storage()
            .persistent()
            .get(&DataKey::Settlement(settlement_id))
    }

    pub fn settlements(e: Env) -> Vec<SettlementRecord> {
        let ids: Vec<String> = e
            .storage()
            .persistent()
            .get(&DataKey::SettlementIndex)
            .unwrap_or(Vec::new(&e));
        let mut records = Vec::new(&e);
        for index in 0..ids.len() {
            let id = ids.get(index).unwrap();
            if let Some(record) = e.storage().persistent().get(&DataKey::Settlement(id)) {
                records.push_back(record);
            }
        }
        records
    }

    pub fn withdraw_fees(
        e: Env,
        admin: Address,
        recipient: Address,
        amount: i128,
    ) -> Result<(), MandateError> {
        admin.require_auth();
        let stored_admin: Address = e.storage().instance().get(&DataKey::Admin).unwrap();
        if admin != stored_admin {
            return Err(MandateError::Unauthorized);
        }
        if amount <= 0 || amount > instance_i128(&e, DataKey::PlatformFees) {
            return Err(MandateError::InvalidAmount);
        }
        token_client(&e).transfer(&e.current_contract_address(), &recipient, &amount);
        add_instance_i128(&e, DataKey::PlatformFees, -amount);
        Ok(())
    }

    pub fn platform_fees(e: Env) -> i128 {
        instance_i128(&e, DataKey::PlatformFees)
    }

    pub fn invariant(e: Env) -> InvariantRecord {
        let token_balance = token_client(&e).balance(&e.current_contract_address());
        let customer_available = instance_i128(&e, DataKey::TotalCustomerAvailable);
        let merchant_entitlements = instance_i128(&e, DataKey::TotalMerchantEntitlements);
        let platform_fees = instance_i128(&e, DataKey::PlatformFees);
        let reserved = instance_i128(&e, DataKey::Reserved);
        let liabilities = customer_available + merchant_entitlements + platform_fees + reserved;
        InvariantRecord {
            token_balance,
            liabilities,
            customer_available,
            merchant_entitlements,
            platform_fees,
            reserved,
            balanced: token_balance == liabilities,
        }
    }
}

#[cfg(test)]
mod tests;
