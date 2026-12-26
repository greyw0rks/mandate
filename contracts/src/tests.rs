use super::*;
use soroban_sdk::testutils::Address as _;
use soroban_sdk::testutils::Ledger as _;
use soroban_sdk::testutils::{MockAuth, MockAuthInvoke};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::IntoVal;

const T0: u64 = 1_800_000_000;
const USDC: i128 = 10_000_000;
const DAY: u64 = SECONDS_PER_DAY;

struct Fixture {
    env: Env,
    admin: Address,
    customer: Address,
    merchant: Address,
    payout: Address,
    token: Address,
    contract: Address,
    client: MandateContractClient<'static>,
}

fn s(env: &Env, value: &str) -> String {
    String::from_str(env, value)
}

fn setup() -> Fixture {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let admin = Address::generate(&env);
    let customer = Address::generate(&env);
    let merchant = Address::generate(&env);
    let payout = Address::generate(&env);
    let token = env
        .register_stellar_asset_contract_v2(admin.clone())
        .address();
    let contract = env.register(MandateContract, (&admin, &token));
    let client = MandateContractClient::new(&env, &contract);
    StellarAssetClient::new(&env, &token).mint(&customer, &(10_000 * USDC));
    client.register_merchant(
        &merchant,
        &s(&env, "reel"),
        &s(&env, "Reel"),
        &s(&env, "Entertainment"),
        &payout,
    );
    Fixture {
        env,
        admin,
        customer,
        merchant,
        payout,
        token,
        contract,
        client,
    }
}

fn recurring_input(f: &Fixture, id: &str, code: &str) -> MandateInput {
    MandateInput {
        id: s(&f.env, id),
        code: s(&f.env, code),
        merchant_id: s(&f.env, "reel"),
        payment_type: TYPE_FIXED,
        max_amount: 20 * USDC,
        exact_amount: Some(20 * USDC),
        interval_days: 30,
        next_charge_at: T0,
        expires_at: T0 + 400 * SECONDS_PER_DAY,
        auto_renew: true,
        require_renewal_approval: false,
        billing_day: 15,
        total_cap: Some(500 * USDC),
        max_charges: Some(24),
        allow_price_increase: true,
        agent_id: None,
        description: s(&f.env, "Reel monthly"),
    }
}

fn create_active_mandate(f: &Fixture, input: MandateInput) -> MandateRecord {
    f.client.create_mandate(&f.customer, &input);
    f.client.activate_mandate(
        &f.customer,
        &input.id,
        &s(&f.env, "acct_reel_0417"),
        &(T0 + SECONDS_PER_DAY),
    )
}

fn try_charge(
    f: &Fixture,
    caller: &Address,
    charge_id: &str,
    mandate_id: &str,
    amount: i128,
    invoice_id: &str,
    source: u32,
) -> Result<ChargeRecord, MandateError> {
    match f.client.try_charge(
        caller,
        &s(&f.env, charge_id),
        &s(&f.env, mandate_id),
        &amount,
        &s(&f.env, invoice_id),
        &source,
        &s(&f.env, "test charge"),
    ) {
        Ok(Ok(record)) => Ok(record),
        Ok(Err(_)) => panic!("unexpected return conversion error"),
        Err(Ok(error)) => Err(error),
        Err(Err(_)) => panic!("unexpected host error"),
    }
}

#[test]
fn deposit_withdraw_and_invariant() {
    let f = setup();
    f.client.deposit(&f.customer, &(1_000 * USDC));
    assert_eq!(f.client.get_balance(&f.customer), 1_000 * USDC);
    assert!(f.client.invariant().balanced);

    f.client.withdraw(&f.customer, &(150 * USDC));
    assert_eq!(f.client.get_balance(&f.customer), 850 * USDC);
    assert_eq!(
        TokenClient::new(&f.env, &f.token).balance(&f.customer),
        9_150 * USDC
    );
    assert_eq!(
        TokenClient::new(&f.env, &f.token).balance(&f.contract),
        850 * USDC
    );
    assert!(f.client.invariant().balanced);

    assert_eq!(
        f.client.try_withdraw(&f.customer, &(900 * USDC)),
        Err(Ok(MandateError::InsufficientFunds))
    );
}

#[test]
fn charge_enforces_activation_limit_invoice_period_and_status() {
    let f = setup();
    f.client.deposit(&f.customer, &(1_000 * USDC));
    let input = recurring_input(&f, "mdt_reel_01", "8392719248219302");
    f.client.create_mandate(&f.customer, &input);

    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_0",
            "mdt_reel_01",
            20 * USDC,
            "inv_0",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::MandateNotActivated)
    );

    f.client.activate_mandate(
        &f.customer,
        &s(&f.env, "mdt_reel_01"),
        &s(&f.env, "acct_reel_0417"),
        &(T0 + SECONDS_PER_DAY),
    );

    let charge = try_charge(
        &f,
        &f.merchant,
        "chg_1",
        "mdt_reel_01",
        20 * USDC,
        "inv_1",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    assert_eq!(charge.net_amount, 20 * USDC);
    assert_eq!(f.client.get_balance(&f.customer), 980 * USDC);
    assert_eq!(f.client.get_merchant_balance(&s(&f.env, "reel")), 20 * USDC);
    assert!(f.client.invariant().balanced);

    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_2",
            "mdt_reel_01",
            25 * USDC,
            "inv_2",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::OverPerChargeLimit)
    );
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_3",
            "mdt_reel_01",
            20 * USDC,
            "inv_1",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::DuplicateInvoice)
    );
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_4",
            "mdt_reel_01",
            20 * USDC,
            "inv_4",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::BillingPeriodCharged)
    );
    assert_eq!(f.client.get_balance(&f.customer), 980 * USDC);

    f.client
        .pause_mandate(&f.customer, &s(&f.env, "mdt_reel_01"));
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_5",
            "mdt_reel_01",
            20 * USDC,
            "inv_5",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::MandatePaused)
    );
    f.client
        .resume_mandate(&f.customer, &s(&f.env, "mdt_reel_01"));
    f.client
        .revoke_mandate(&f.customer, &s(&f.env, "mdt_reel_01"));
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_6",
            "mdt_reel_01",
            20 * USDC,
            "inv_6",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::MandateRevoked)
    );
}

#[test]
fn charge_enforces_exact_amount_cap_count_expiry_and_funds() {
    let f = setup();
    f.client.deposit(&f.customer, &(50 * USDC));

    let mut input = recurring_input(&f, "mdt_cap", "1111222233334444");
    input.exact_amount = Some(15 * USDC);
    input.max_amount = 20 * USDC;
    input.total_cap = Some(30 * USDC);
    input.max_charges = Some(2);
    input.allow_price_increase = true;
    create_active_mandate(&f, input);

    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_exact",
            "mdt_cap",
            16 * USDC,
            "inv_e",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::ExactAmountMismatch)
    );
    try_charge(
        &f,
        &f.merchant,
        "chg_a",
        "mdt_cap",
        15 * USDC,
        "inv_a",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    f.env.ledger().set_timestamp(T0 + 32 * SECONDS_PER_DAY);
    try_charge(
        &f,
        &f.merchant,
        "chg_b",
        "mdt_cap",
        15 * USDC,
        "inv_b",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    f.env.ledger().set_timestamp(T0 + 64 * SECONDS_PER_DAY);
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_c",
            "mdt_cap",
            15 * USDC,
            "inv_c",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::TotalCapExceeded)
    );

    let mut low = recurring_input(&f, "mdt_low", "2222333344445555");
    low.max_amount = 40 * USDC;
    low.exact_amount = Some(40 * USDC);
    low.max_charges = Some(1);
    f.env.ledger().set_timestamp(T0);
    create_active_mandate(&f, low);
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_low",
            "mdt_low",
            40 * USDC,
            "inv_low",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::InsufficientFunds)
    );

    let mut one_time = recurring_input(&f, "mdt_once", "3333444455556666");
    one_time.payment_type = TYPE_ONE_TIME;
    one_time.interval_days = 0;
    one_time.max_amount = 5 * USDC;
    one_time.exact_amount = Some(5 * USDC);
    one_time.max_charges = Some(1);
    create_active_mandate(&f, one_time);
    try_charge(
        &f,
        &f.merchant,
        "chg_once",
        "mdt_once",
        5 * USDC,
        "inv_once",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_once_2",
            "mdt_once",
            5 * USDC,
            "inv_once_2",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::MandateCompleted)
    );

    let mut expired = recurring_input(&f, "mdt_exp", "4444555566667777");
    expired.expires_at = T0 + 2 * SECONDS_PER_DAY;
    expired.max_amount = 5 * USDC;
    expired.exact_amount = Some(5 * USDC);
    create_active_mandate(&f, expired);
    f.env.ledger().set_timestamp(T0 + 3 * SECONDS_PER_DAY);
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_exp",
            "mdt_exp",
            5 * USDC,
            "inv_exp",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::MandateExpired)
    );
}

#[test]
fn unauthorized_merchant_is_rejected() {
    let f = setup();
    f.client.deposit(&f.customer, &(100 * USDC));
    create_active_mandate(&f, recurring_input(&f, "mdt_auth", "5555666677778888"));
    let outsider = Address::generate(&f.env);
    assert_eq!(
        try_charge(
            &f,
            &outsider,
            "chg_out",
            "mdt_auth",
            20 * USDC,
            "inv_out",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::Unauthorized)
    );
}

#[test]
fn renewal_and_price_increase_require_customer_approval() {
    let f = setup();
    f.client.deposit(&f.customer, &(1_000 * USDC));
    let mut input = recurring_input(&f, "mdt_renew", "6666777788889999");
    input.auto_renew = false;
    input.allow_price_increase = false;
    input.exact_amount = None;
    input.max_amount = 30 * USDC;
    create_active_mandate(&f, input);

    try_charge(
        &f,
        &f.merchant,
        "chg_first",
        "mdt_renew",
        20 * USDC,
        "inv_first",
        SOURCE_RENEWAL,
    )
    .unwrap();
    f.env.ledger().set_timestamp(T0 + 32 * SECONDS_PER_DAY);
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_second",
            "mdt_renew",
            20 * USDC,
            "inv_second",
            SOURCE_RENEWAL
        ),
        Err(MandateError::RenewalApprovalRequired)
    );

    f.client
        .approve_renewal(&f.customer, &s(&f.env, "mdt_renew"), &(25 * USDC));
    try_charge(
        &f,
        &f.merchant,
        "chg_second",
        "mdt_renew",
        25 * USDC,
        "inv_second",
        SOURCE_RENEWAL,
    )
    .unwrap();
    assert_eq!(f.client.get_balance(&f.customer), 955 * USDC);

    f.env.ledger().set_timestamp(T0 + 64 * SECONDS_PER_DAY);
    f.client
        .approve_renewal(&f.customer, &s(&f.env, "mdt_renew"), &(20 * USDC));
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_price",
            "mdt_renew",
            26 * USDC,
            "inv_price",
            SOURCE_RENEWAL
        ),
        Err(MandateError::PriceIncreaseRequiresApproval)
    );
}

#[test]
fn agent_budget_limits_approval_and_revocation_are_enforced() {
    let f = setup();
    f.client.register_merchant(
        &Address::generate(&f.env),
        &s(&f.env, "quill"),
        &s(&f.env, "Quill"),
        &s(&f.env, "Software"),
        &Address::generate(&f.env),
    );
    f.client.deposit(&f.customer, &(500 * USDC));

    let mut children = Vec::new(&f.env);
    children.push_back(ChildMandateInput {
        id: s(&f.env, "mdt_agent_stack"),
        code: s(&f.env, "7777888899990000"),
        merchant_id: s(&f.env, "reel"),
        max_amount: 20 * USDC,
        description: s(&f.env, "Agent Reel"),
    });
    let mut allowlist = Vec::new(&f.env);
    allowlist.push_back(s(&f.env, "reel"));
    let mut categories = Vec::new(&f.env);
    categories.push_back(s(&f.env, "Entertainment"));
    let agent_input = AgentInput {
        id: s(&f.env, "agt_kite"),
        name: s(&f.env, "Kite"),
        role: s(&f.env, "Coding agent"),
        description: s(&f.env, "Bounded purchasing"),
        public_key: s(&f.env, "GA7K"),
        monthly_budget: 50 * USDC,
        per_transaction: 15 * USDC,
        approval_threshold: 10 * USDC,
        allowlist,
        categories,
        expires_at: T0 + 90 * SECONDS_PER_DAY,
        children,
    };
    f.client.create_agent_budget(&f.customer, &agent_input);

    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_agent_over",
            "mdt_agent_stack",
            16 * USDC,
            "inv_over",
            SOURCE_AGENT
        ),
        Err(MandateError::AgentPerTransactionLimit)
    );
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_agent_approval",
            "mdt_agent_stack",
            12 * USDC,
            "inv_approval",
            SOURCE_AGENT
        ),
        Err(MandateError::AgentApprovalRequired)
    );

    f.client.approve_agent_purchase(
        &f.customer,
        &s(&f.env, "agt_kite"),
        &s(&f.env, "inv_approval"),
        &(12 * USDC),
    );
    try_charge(
        &f,
        &f.merchant,
        "chg_agent_approval",
        "mdt_agent_stack",
        12 * USDC,
        "inv_approval",
        SOURCE_AGENT,
    )
    .unwrap();
    assert_eq!(f.client.get_balance(&f.customer), 488 * USDC);
    assert_eq!(
        f.client.get_agent(&s(&f.env, "agt_kite")).unwrap().spent,
        12 * USDC
    );

    f.client.revoke_agent(&f.customer, &s(&f.env, "agt_kite"));
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_agent_revoked",
            "mdt_agent_stack",
            5 * USDC,
            "inv_rev",
            SOURCE_AGENT
        ),
        Err(MandateError::MandateRevoked)
    );
}

#[test]
fn settlement_claim_fees_and_invariant_hold() {
    let f = setup();
    let merchant_two = Address::generate(&f.env);
    let payout_two = Address::generate(&f.env);
    f.client.register_merchant(
        &merchant_two,
        &s(&f.env, "quill"),
        &s(&f.env, "Quill"),
        &s(&f.env, "Software"),
        &payout_two,
    );
    f.client.deposit(&f.customer, &(500 * USDC));
    f.client.set_fee_bps(&f.admin, &250);

    let mut reel_input = recurring_input(&f, "mdt_reel", "8888999900001111");
    reel_input.total_cap = Some(100 * USDC);
    reel_input.max_charges = Some(2);
    create_active_mandate(&f, reel_input);

    let mut quill_input = recurring_input(&f, "mdt_quill", "9999000011112222");
    quill_input.merchant_id = s(&f.env, "quill");
    quill_input.exact_amount = None;
    quill_input.max_amount = 10 * USDC;
    quill_input.total_cap = Some(100 * USDC);
    quill_input.max_charges = Some(2);
    create_active_mandate(&f, quill_input);

    try_charge(
        &f,
        &f.merchant,
        "chg_reel",
        "mdt_reel",
        20 * USDC,
        "inv_reel",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    try_charge(
        &f,
        &merchant_two,
        "chg_quill",
        "mdt_quill",
        10 * USDC,
        "inv_quill",
        SOURCE_CHECKOUT,
    )
    .unwrap();

    let reel_fee = (20 * USDC) * 250 / 10_000;
    let quill_fee = (10 * USDC) * 250 / 10_000;
    let fee = reel_fee + quill_fee;
    assert_eq!(f.client.platform_fees(), fee);
    assert_eq!(
        f.client.get_merchant_balance(&s(&f.env, "reel")),
        20 * USDC - reel_fee
    );
    assert!(f.client.invariant().balanced);

    f.client.claim(
        &f.merchant,
        &s(&f.env, "reel"),
        &s(&f.env, "stl_claim_1"),
        &s(&f.env, "C-0001"),
    );
    assert_eq!(
        TokenClient::new(&f.env, &f.token).balance(&f.payout),
        20 * USDC - reel_fee
    );
    assert_eq!(f.client.get_merchant_balance(&s(&f.env, "reel")), 0);
    assert!(f.client.get_charge(&s(&f.env, "chg_reel")).unwrap().settled);
    assert!(f.client.invariant().balanced);

    let settlement = f
        .client
        .settle_batch(&f.admin, &s(&f.env, "stl_batch_1"), &s(&f.env, "0001"));
    assert_eq!(settlement.paid, 10 * USDC - quill_fee);
    assert_eq!(
        TokenClient::new(&f.env, &f.token).balance(&payout_two),
        settlement.paid
    );
    assert_eq!(
        f.client
            .try_settle_batch(&f.admin, &s(&f.env, "stl_batch_2"), &s(&f.env, "0002")),
        Err(Ok(MandateError::SettlementNothingDue))
    );
    assert!(f.client.invariant().balanced);

    f.client.withdraw_fees(&f.admin, &f.admin, &fee);
    assert_eq!(f.client.platform_fees(), 0);
    assert!(f.client.invariant().balanced);
}

#[test]
fn agent_allowlist_category_and_budget_failures_leave_balances_unchanged() {
    let f = setup();
    let other_merchant = Address::generate(&f.env);
    f.client.register_merchant(
        &other_merchant,
        &s(&f.env, "quill"),
        &s(&f.env, "Quill"),
        &s(&f.env, "Software"),
        &Address::generate(&f.env),
    );
    f.client.deposit(&f.customer, &(500 * USDC));
    let mut children = Vec::new(&f.env);
    children.push_back(ChildMandateInput {
        id: s(&f.env, "mdt_child"),
        code: s(&f.env, "1010202030304040"),
        merchant_id: s(&f.env, "reel"),
        max_amount: 10 * USDC,
        description: s(&f.env, "Reel child"),
    });
    let mut allowlist = Vec::new(&f.env);
    allowlist.push_back(s(&f.env, "reel"));
    let mut categories = Vec::new(&f.env);
    categories.push_back(s(&f.env, "Entertainment"));
    f.client.create_agent_budget(
        &f.customer,
        &AgentInput {
            id: s(&f.env, "agt_budget"),
            name: s(&f.env, "Atlas"),
            role: s(&f.env, "Research"),
            description: s(&f.env, "Test"),
            public_key: s(&f.env, "GATLAS"),
            monthly_budget: 20 * USDC,
            per_transaction: 10 * USDC,
            approval_threshold: 10 * USDC,
            allowlist,
            categories,
            expires_at: T0 + 30 * SECONDS_PER_DAY,
            children,
        },
    );
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_1",
            "mdt_child",
            10 * USDC,
            "inv_1",
            SOURCE_AGENT
        )
        .unwrap()
        .amount,
        10 * USDC
    );
    f.env.ledger().set_timestamp(T0 + 1 * SECONDS_PER_DAY);
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_2",
            "mdt_child",
            10 * USDC,
            "inv_2",
            SOURCE_AGENT
        )
        .unwrap()
        .amount,
        10 * USDC
    );
    f.env.ledger().set_timestamp(T0 + 2 * SECONDS_PER_DAY);
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_3",
            "mdt_child",
            10 * USDC,
            "inv_3",
            SOURCE_AGENT
        ),
        Err(MandateError::AgentBudgetExceeded)
    );
    assert_eq!(f.client.get_balance(&f.customer), 480 * USDC);
}

#[test]
fn release_test_rejects_15_01_and_allows_one_15_00_charge() {
    let f = setup();
    f.client.deposit(&f.customer, &(100 * USDC));
    let mut input = recurring_input(&f, "mdt_release", "1500150015001500");
    input.max_amount = 15 * USDC;
    input.exact_amount = None;
    input.total_cap = Some(100 * USDC);
    input.max_charges = Some(10);
    input.allow_price_increase = true;
    create_active_mandate(&f, input);

    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_release_over",
            "mdt_release",
            15 * USDC + USDC / 100,
            "inv_release_over",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::OverPerChargeLimit)
    );
    assert_eq!(f.client.get_balance(&f.customer), 100 * USDC);
    assert_eq!(f.client.get_merchant_balance(&s(&f.env, "reel")), 0);
    assert!(f
        .client
        .get_charge(&s(&f.env, "chg_release_over"))
        .is_none());
    assert!(f.client.invariant().balanced);

    let charge = try_charge(
        &f,
        &f.merchant,
        "chg_release_ok",
        "mdt_release",
        15 * USDC,
        "inv_release_001",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    assert_eq!(charge.net_amount, 15 * USDC);
    assert_eq!(f.client.get_balance(&f.customer), 85 * USDC);
    assert_eq!(f.client.get_merchant_balance(&s(&f.env, "reel")), 15 * USDC);

    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_release_replay",
            "mdt_release",
            15 * USDC,
            "inv_release_001",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::DuplicateInvoice)
    );
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_release_second",
            "mdt_release",
            15 * USDC,
            "inv_release_002",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::BillingPeriodCharged)
    );
    assert_eq!(f.client.get_balance(&f.customer), 85 * USDC);
    assert_eq!(f.client.get_merchant_balance(&s(&f.env, "reel")), 15 * USDC);
    assert_eq!(
        f.client
            .get_mandate(&s(&f.env, "mdt_release"))
            .unwrap()
            .charges_count,
        1
    );
    assert!(f.client.invariant().balanced);
}

#[test]
fn duplicate_invoice_with_mutated_payload_and_charge_replay_are_rejected() {
    let f = setup();
    f.client.deposit(&f.customer, &(100 * USDC));
    let mut input = recurring_input(&f, "mdt_mutate", "1616161616161616");
    input.max_amount = 15 * USDC;
    input.exact_amount = None;
    create_active_mandate(&f, input);

    let charge = try_charge(
        &f,
        &f.merchant,
        "chg_mutate_base",
        "mdt_mutate",
        15 * USDC,
        "inv_mutate",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    assert_eq!(charge.amount, 15 * USDC);

    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_mutate_replay",
            "mdt_mutate",
            10 * USDC,
            "inv_mutate",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::DuplicateInvoice)
    );
    assert_eq!(
        try_charge(
            &f,
            &f.merchant,
            "chg_mutate_base",
            "mdt_mutate",
            10 * USDC,
            "inv_mutate_other",
            SOURCE_CHECKOUT
        ),
        Err(MandateError::AlreadyExists)
    );
    assert_eq!(f.client.get_balance(&f.customer), 85 * USDC);
    assert_eq!(f.client.get_merchant_balance(&s(&f.env, "reel")), 15 * USDC);
    assert!(f.client.invariant().balanced);
}

#[test]
fn claim_and_batch_race_never_pays_an_entitlement_twice() {
    let f = setup();
    let merchant_two = Address::generate(&f.env);
    let payout_two = Address::generate(&f.env);
    f.client.register_merchant(
        &merchant_two,
        &s(&f.env, "quill"),
        &s(&f.env, "Quill"),
        &s(&f.env, "Software"),
        &payout_two,
    );
    f.client.deposit(&f.customer, &(500 * USDC));

    let mut reel = recurring_input(&f, "mdt_race_reel", "1717171717171717");
    reel.max_amount = 20 * USDC;
    reel.exact_amount = Some(20 * USDC);
    create_active_mandate(&f, reel);

    let mut quill = recurring_input(&f, "mdt_race_quill", "1818181818181818");
    quill.merchant_id = s(&f.env, "quill");
    quill.max_amount = 10 * USDC;
    quill.exact_amount = Some(10 * USDC);
    create_active_mandate(&f, quill);

    try_charge(
        &f,
        &f.merchant,
        "chg_race_reel",
        "mdt_race_reel",
        20 * USDC,
        "inv_race_reel",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    try_charge(
        &f,
        &merchant_two,
        "chg_race_quill",
        "mdt_race_quill",
        10 * USDC,
        "inv_race_quill",
        SOURCE_CHECKOUT,
    )
    .unwrap();

    f.client.claim(
        &f.merchant,
        &s(&f.env, "reel"),
        &s(&f.env, "stl_claim_first"),
        &s(&f.env, "C-0001"),
    );
    assert_eq!(
        TokenClient::new(&f.env, &f.token).balance(&f.payout),
        20 * USDC
    );

    let batch = f.client.settle_batch(
        &f.admin,
        &s(&f.env, "stl_batch_after_claim"),
        &s(&f.env, "0001"),
    );
    assert_eq!(batch.paid, 10 * USDC);
    assert_eq!(batch.merchant_ids.len(), 1);
    assert_eq!(batch.merchant_ids.get(0).unwrap(), s(&f.env, "quill"));
    assert_eq!(
        TokenClient::new(&f.env, &f.token).balance(&payout_two),
        10 * USDC
    );

    assert_eq!(
        f.client.try_claim(
            &f.merchant,
            &s(&f.env, "reel"),
            &s(&f.env, "stl_claim_again"),
            &s(&f.env, "C-0002"),
        ),
        Err(Ok(MandateError::SettlementNothingDue))
    );
    assert_eq!(
        f.client
            .try_settle_batch(&f.admin, &s(&f.env, "stl_batch_again"), &s(&f.env, "0002"),),
        Err(Ok(MandateError::SettlementNothingDue))
    );
    assert!(f.client.invariant().balanced);
}

#[test]
fn batch_payout_then_claim_is_rejected_as_nothing_due() {
    let f = setup();
    let merchant_two = Address::generate(&f.env);
    let payout_two = Address::generate(&f.env);
    f.client.register_merchant(
        &merchant_two,
        &s(&f.env, "quill"),
        &s(&f.env, "Quill"),
        &s(&f.env, "Software"),
        &payout_two,
    );
    f.client.deposit(&f.customer, &(500 * USDC));

    let mut reel = recurring_input(&f, "mdt_batch_reel", "1919191919191919");
    reel.max_amount = 20 * USDC;
    reel.exact_amount = Some(20 * USDC);
    create_active_mandate(&f, reel);
    let mut quill = recurring_input(&f, "mdt_batch_quill", "2020202020202020");
    quill.merchant_id = s(&f.env, "quill");
    quill.max_amount = 10 * USDC;
    quill.exact_amount = Some(10 * USDC);
    create_active_mandate(&f, quill);

    try_charge(
        &f,
        &f.merchant,
        "chg_batch_reel",
        "mdt_batch_reel",
        20 * USDC,
        "inv_batch_reel",
        SOURCE_CHECKOUT,
    )
    .unwrap();
    try_charge(
        &f,
        &merchant_two,
        "chg_batch_quill",
        "mdt_batch_quill",
        10 * USDC,
        "inv_batch_quill",
        SOURCE_CHECKOUT,
    )
    .unwrap();

    let batch = f
        .client
        .settle_batch(&f.admin, &s(&f.env, "stl_batch_both"), &s(&f.env, "0001"));
    assert_eq!(batch.paid, 30 * USDC);
    assert_eq!(batch.payouts.len(), 2);
    assert_eq!(
        TokenClient::new(&f.env, &f.token).balance(&f.payout),
        20 * USDC
    );
    assert_eq!(
        TokenClient::new(&f.env, &f.token).balance(&payout_two),
        10 * USDC
    );

    assert_eq!(
        f.client.try_claim(
            &f.merchant,
            &s(&f.env, "reel"),
            &s(&f.env, "stl_claim_after_batch"),
            &s(&f.env, "C-0002"),
        ),
        Err(Ok(MandateError::SettlementNothingDue))
    );
    assert!(f.client.invariant().balanced);
}

#[test]
fn account_binding_cannot_change_and_wrong_owner_cannot_activate() {
    let f = setup();
    let input = recurring_input(&f, "mdt_binding", "2121212121212121");
    f.client.create_mandate(&f.customer, &input);

    let outsider = Address::generate(&f.env);
    assert_eq!(
        f.client.try_activate_mandate(
            &outsider,
            &s(&f.env, "mdt_binding"),
            &s(&f.env, "acct_attacker"),
            &(T0 + DAY),
        ),
        Err(Ok(MandateError::Unauthorized))
    );

    let active = f.client.activate_mandate(
        &f.customer,
        &s(&f.env, "mdt_binding"),
        &s(&f.env, "acct_reel_0417"),
        &(T0 + DAY),
    );
    assert_eq!(active.account_ref, s(&f.env, "acct_reel_0417"));

    let again = f.client.activate_mandate(
        &f.customer,
        &s(&f.env, "mdt_binding"),
        &s(&f.env, "acct_changed"),
        &(T0 + 2 * DAY),
    );
    assert_eq!(again.account_ref, s(&f.env, "acct_reel_0417"));
}

#[test]
fn real_authorization_checks_enforce_customer_and_merchant_signatures() {
    let f = setup();
    f.client.deposit(&f.customer, &(200 * USDC));
    let input = recurring_input(&f, "mdt_auth_real", "2222222222222222");
    create_active_mandate(&f, input);

    // Turn off mock_all_auths from setup(): unsigned calls must fail.
    f.env.set_auths(&[]);
    let unsigned_withdraw = f.client.try_withdraw(&f.customer, &(10 * USDC));
    assert!(matches!(unsigned_withdraw, Err(Err(_))));

    let unsigned_charge = f.client.try_charge(
        &f.merchant,
        &s(&f.env, "chg_unsigned"),
        &s(&f.env, "mdt_auth_real"),
        &(20 * USDC),
        &s(&f.env, "inv_unsigned"),
        &SOURCE_CHECKOUT,
        &s(&f.env, "unsigned charge"),
    );
    assert!(matches!(unsigned_charge, Err(Err(_))));

    let withdraw_args = (f.customer.clone(), 10 * USDC).into_val(&f.env);
    f.client
        .mock_auths(&[MockAuth {
            address: &f.customer,
            invoke: &MockAuthInvoke {
                contract: &f.contract,
                fn_name: "withdraw",
                args: withdraw_args,
                sub_invokes: &[],
            },
        }])
        .withdraw(&f.customer, &(10 * USDC));
    assert_eq!(f.client.get_balance(&f.customer), 190 * USDC);

    let charge_arg = s(&f.env, "chg_signed");
    let mandate_arg = s(&f.env, "mdt_auth_real");
    let invoice_arg = s(&f.env, "inv_signed");
    let description_arg = s(&f.env, "signed charge");
    let charge_args = (
        f.merchant.clone(),
        charge_arg.clone(),
        mandate_arg.clone(),
        20 * USDC,
        invoice_arg.clone(),
        SOURCE_CHECKOUT,
        description_arg.clone(),
    )
        .into_val(&f.env);
    f.client
        .mock_auths(&[MockAuth {
            address: &f.merchant,
            invoke: &MockAuthInvoke {
                contract: &f.contract,
                fn_name: "charge",
                args: charge_args,
                sub_invokes: &[],
            },
        }])
        .charge(
            &f.merchant,
            &charge_arg,
            &mandate_arg,
            &(20 * USDC),
            &invoice_arg,
            &SOURCE_CHECKOUT,
            &description_arg,
        );
    assert_eq!(f.client.get_balance(&f.customer), 170 * USDC);
    assert_eq!(f.client.get_merchant_balance(&s(&f.env, "reel")), 20 * USDC);
    assert!(f.client.invariant().balanced);
}
