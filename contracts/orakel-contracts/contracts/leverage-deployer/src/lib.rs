//! Atomic deploy-and-initialize factory for the SDK 21 leverage pool.
//!
//! The deployment salt is bound to the intended admin. Another account cannot
//! front-run the same contract address with itself as admin, and using the
//! victim admin requires the victim's authorization.

#![no_std]

use soroban_sdk::{
    contract, contractclient, contractimpl, contracttype, symbol_short, xdr::ToXdr, Address,
    BytesN, Env,
};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RiskConfig {
    pub max_leverage_bps: u32,
    pub origination_fee_bps: u32,
    pub max_utilization_bps: u32,
    pub market_exposure_bps: u32,
    pub maintenance_margin_bps: u32,
    pub liquidation_bonus_bps: u32,
    pub min_time_to_lock: u64,
}

#[contractclient(name = "LeveragePoolClient")]
pub trait LeveragePoolInterface {
    fn initialize(
        env: Env,
        admin: Address,
        token: Address,
        market_contract: Address,
        risk: RiskConfig,
    );
}

#[contract]
pub struct OrakelLeverageDeployer;

#[contractimpl]
impl OrakelLeverageDeployer {
    pub fn deploy_and_initialize(
        env: Env,
        admin: Address,
        token: Address,
        market_contract: Address,
        risk: RiskConfig,
        wasm_hash: BytesN<32>,
        user_salt: BytesN<32>,
    ) -> Address {
        admin.require_auth();
        let salt = admin_bound_salt(&env, &admin, &user_salt);
        let address = env.deployer().with_current_contract(salt).deploy(wasm_hash);

        LeveragePoolClient::new(&env, &address).initialize(&admin, &token, &market_contract, &risk);
        env.events().publish(
            (symbol_short!("lev_depl"), admin),
            (address.clone(), token, market_contract),
        );
        address
    }

    pub fn predicted_address(env: Env, admin: Address, user_salt: BytesN<32>) -> Address {
        let salt = admin_bound_salt(&env, &admin, &user_salt);
        env.deployer()
            .with_current_contract(salt)
            .deployed_address()
    }

    pub fn version(_env: Env) -> u32 {
        1
    }
}

fn admin_bound_salt(env: &Env, admin: &Address, user_salt: &BytesN<32>) -> BytesN<32> {
    let mut preimage = admin.clone().to_xdr(env);
    preimage.append(&user_salt.clone().to_xdr(env));
    env.crypto().sha256(&preimage).to_bytes()
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn same_user_salt_produces_different_addresses_for_different_admins() {
        let env = Env::default();
        let contract = env.register_contract(None, OrakelLeverageDeployer);
        let client = OrakelLeverageDeployerClient::new(&env, &contract);
        let admin_a = Address::generate(&env);
        let admin_b = Address::generate(&env);
        let user_salt = BytesN::from_array(&env, &[7; 32]);

        let a = client.predicted_address(&admin_a, &user_salt);
        let b = client.predicted_address(&admin_b, &user_salt);
        assert_ne!(a, b);
    }
}
