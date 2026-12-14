// Chain constants + featured launch. Deliberately SDK-free so the app shell
// (header, hero, wallet popup) loads without pulling the whole Ammora SDK
// into the first chunk; screens lazy-load the SDK when opened.
import type { Address } from 'viem'

export const RPC_URL = 'https://sepolia-rpc.giwa.io'
export const EXPLORER_URL = 'https://sepolia-explorer.giwa.io'
export const CHAIN_ID = 91342

export const giwaSepolia = {
  id: 91342,
  name: 'GIWA Sepolia',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: 'GIWA Sepolia Explorer', url: EXPLORER_URL } },
} as const

export const txLink = (hash: string) => `${EXPLORER_URL}/tx/${hash}`
export const addressLink = (addr: string) => `${EXPLORER_URL}/address/${addr}`
export const shortAddr = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`

// --- Featured demo launch: GiwaPad (GPAD), launched + graduated by GiwaPad itself ---
export const FEATURED_LAUNCH = {
  name: 'GiwaPad',
  symbol: 'GPAD',
  decimals: 9,
  configId: '97',
  templateId: '45',
  token: '0x4323B63F87bE2E3916DcbC3f33Ef4d9BB3252713' as Address,
  curve: '0xFe0f5ae0beD24C926f94447758838c61c9BA3503' as Address,
  pool: '0x9a10CbA9f8ebD9AD6d9ea541E8e82EeEa4f3822e' as Address,
  feeVault: '0x414Be4a093fDFd7292dCa95C4D6fdD3905Ee6800' as Address,
  txs: {
    wrap: '0xcc8488330802a7d4ad9e00495a0c55d5b434180594e545045e7e97038f521751',
    config: '0xcba61ce61eb04e282222bbd7abe6474ed5560636465f2c00f3ed0d8b6f77ebc2',
    launch: '0xe85693c802bfea6ef126365eb656d498ba1ba24db10ec597df974018bec99425',
    buy1: '0x56fcf0edf58ec589ebf426af27a2a731c280acee436f4740fd36c2a651a1e7d2',
    buy2: '0xe3d5f80328582b24616a085a4b228b30a76cd4fa24fbef25ce9f74f64a90cf0d',
    migrate: '0x3d942e85bc529ddf0ee9e501054d942236ae92a955a9f76837dcc15a48cccccf',
    postBuy: '0x452d8de66b75823dde85447625dbd24ecb966246692f49ec84a20ec010d51446',
    postSell: '0xe3882926f22b6030145ccc5e69ee737158e297c0a72623e89a07d1aa2c973212',
    feeClaim: '0x6b6b0a88e5563ba17b6d8aad2cfa0c508b78586e0bef38e406a4703bc3057ad6',
    lpClaim160: '0x32073774dabcb46a39c74b6ffd65e501d9d850ade88295d08ada79e803d89e53',
    lpClaim161: '0x8b5bf7ebab1cbbd9d93592a27e0360022f3ed0ef62acd9adc18ab91c3e91c9ea',
    lpClaim162: '0x1abb911c0574abc9eceb67975656c8d4924e22c5d8a673e8db6787bab552519a',
  },
}
