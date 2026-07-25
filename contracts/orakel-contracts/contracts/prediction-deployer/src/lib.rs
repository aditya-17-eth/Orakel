//! Atomic deploy-and-initialize factory for Orakel prediction markets.
//!
//! The deployment salt is bound to the intended admin. Deployment and
//! initialization happen in one transaction, so no uninitialized contract
//! instance is exposed for a third party to claim.

#![no_std]

use soroban_sdk::{
    contract, contractclient, contractimpl, symbol_short, xdr::ToXdr, Address, BytesN, Env,
};

#[contractclient(name = "PredictionMarketClient")]
pub trait PredictionMarketInterface {
    fn initialize(
        env: Env,
        admin: Address,
        arbiter: Address,
        token: Address,
        protocol_fee_bps: u32,
        lp_fee_bps: u32,
        min_bond: i128,
    );
}

#[contract]
pub struct OrakelPredictionDeployer;

#[contractimpl]
impl OrakelPredictionDeployer {
    #[allow(clippy::too_many_arguments)]
    pub fn deploy_and_initialize(
        env: Env,
        admin: Address,
        arbiter: Address,
        token: Address,
        protocol_fee_bps: u32,
        lp_fee_bps: u32,
        min_bond: i128,
        wasm_hash: BytesN<32>,
        user_salt: BytesN<32>,
    ) -> Address {
        admin.require_auth();
        let salt = admin_bound_salt(&env, &admin, &user_salt);
        let address = env.deployer().with_current_contract(salt).deploy(wasm_hash);

        PredictionMarketClient::new(&env, &address).initialize(
            &admin,
            &arbiter,
            &token,
            &protocol_fee_bps,
            &lp_fee_bps,
            &min_bond,
        );
        env.events().publish(
            (symbol_short!("mkt_depl"), admin),
            (address.clone(), arbiter, token),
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
    fn deployment_address_is_bound_to_admin() {
        let env = Env::default();
        let contract = env.register_contract(None, OrakelPredictionDeployer);
        let client = OrakelPredictionDeployerClient::new(&env, &contract);
        let admin_a = Address::generate(&env);
        let admin_b = Address::generate(&env);
        let user_salt = BytesN::from_array(&env, &[11; 32]);

        assert_ne!(
            client.predicted_address(&admin_a, &user_salt),
            client.predicted_address(&admin_b, &user_salt)
        );
    }
}
