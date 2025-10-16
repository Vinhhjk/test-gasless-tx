import dotenv from 'dotenv';

import {
    http,
    createPublicClient,
    createWalletClient,
    encodeFunctionData
} from 'viem';
import { createBundlerClient, createPaymasterClient  } from 'viem/account-abstraction';

import { monadTestnet } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import { toMetaMaskSmartAccount, Implementation } from '@metamask/delegation-toolkit';

dotenv.config();

async function createSmartAccount(publicClient, walletClient, owner) {

    const smartAccount = await toMetaMaskSmartAccount({
        client: publicClient,
        implementation: Implementation.Hybrid,
        deployParams: [owner, [], [], []],
        deploySalt: "0x",
        signer: { walletClient },
    });    
    return smartAccount;
}

async function transferTokenWithSmartAccount(publicClient, targetAddress, tokenAddress, amount, smartAccount) {
    const bundlerClient = createBundlerClient({
        client: publicClient,
        transport: http(`https://monad-testnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`),
    });

    const paymasterClient = createPaymasterClient({
        transport: http(`https://monad-testnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`),
    });
    const erc20Abi = [
        {
          "inputs": [
            { "internalType": "address", "name": "to", "type": "address" },
            { "internalType": "uint256", "name": "amount", "type": "uint256" }
          ],
          "name": "transfer",
          "outputs": [{ "internalType": "bool", "name": "", "type": "bool" }],
          "stateMutability": "nonpayable",
          "type": "function"
        }
      ];

    const transferTxData = []
    const transferTx = {
        to: tokenAddress,
        data: encodeFunctionData({ abi: erc20Abi, functionName: 'transfer', args: [targetAddress, amount] }),
    }
    transferTxData.push(transferTx);

    const transferTxHash = await bundlerClient.sendUserOperation({
        account: smartAccount,
        calls: transferTxData,
        paymaster: paymasterClient,
        paymasterContext: {
            policyId: process.env.ALCHEMY_POLICY_ID,
        },
    });
    const transferTokenReceipt = await bundlerClient.waitForUserOperationReceipt({
        hash: transferTxHash,
    });
    return transferTokenReceipt.receipt.transactionHash;
}
async function main() {
    const account = privateKeyToAccount(process.env.PRIVATE_KEY);
    const publicClient = createPublicClient({
        chain: monadTestnet,
        transport: http(),
    });
    const walletClient = createWalletClient({
        chain: monadTestnet,
        transport: http(),
        account,
    });
    const owner = account.address;
    const smartAccount = await createSmartAccount(publicClient, walletClient, owner);
    console.log('Smart Account Address: ', smartAccount.address);
    const transferTokenReceipt = await transferTokenWithSmartAccount(publicClient, "0x51AC36E05CAbD8F40525a314601B540a02bf20a8", "0x861FFB58f5Bc14723FdD2D18F422fa2627b95F8B", 1, smartAccount);
    console.log('Transfer Token Receipt: ', transferTokenReceipt);
}
main();
