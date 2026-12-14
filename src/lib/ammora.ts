// GiwaPad — shared Ammora helpers (GIWA Sepolia, SDK 0.4.2, auto-route).
// All reads use a FRESH block number: the GIWA RPC can serve lagging heads and
// the SDK clients cache their authenticated head, so stale quotes will revert.
// Never import anything from the examples repo — this is our own code.
import { createPublicClient, http, type Address, type Hex, type PublicClient } from 'viem'
import {
  AmmoraV4LaunchCurveClient,
  DammV2Client,
  assertAmmoraV4Config,
  createAmmoraDeploymentSource,
  getAmmoraV4ConfigAtBlock,
  getAmmoraV4NextConfigId,
  giwaSepoliaAutoRouteDeployment,
  giwaSepoliaAutoRoutePoolProfiles,
  planCreateAmmoraV4Config,
  // Runtime exports still missing from the SDK .d.ts (typed in src/sdk-extra.d.ts):
  buildSingleSegmentCurve,
  concentratedDepositQuote,
} from '@ammora-protocol/sdk'
import { RPC_URL, giwaSepolia } from './chain'

export {
  RPC_URL,
  EXPLORER_URL,
  CHAIN_ID,
  giwaSepolia,
  txLink,
  addressLink,
  shortAddr,
  FEATURED_LAUNCH,
} from './chain'

export const DEPLOYMENT = giwaSepoliaAutoRouteDeployment
export const FACTORY = DEPLOYMENT.contracts.launch.factory
export const REGISTRY = DEPLOYMENT.contracts.launch.configRegistry
export const FEE_POLICY = DEPLOYMENT.contracts.launch.feePolicy
export const GRADUATION_ADAPTER = DEPLOYMENT.contracts.launch.graduationAdapter
export const CONC_FACTORY = DEPLOYMENT.contracts.launch.concentratedFactory
export const CONC_MANAGER = DEPLOYMENT.contracts.launch.concentratedPositionManager
export const WETH = DEPLOYMENT.contracts.tokens.wrappedNative as Address
export const NATIVE_ROUTER = DEPLOYMENT.contracts.routers.native

/** Config #6 is quarantined by Ammora's graduation-readiness notice — never use it. */
export const BANNED_TEMPLATE_ID = 6n

export const publicClient: PublicClient = createPublicClient({
  chain: giwaSepolia,
  transport: http(RPC_URL),
})


export function arlClientOptions() {
  return {
    deploymentSource: createAmmoraDeploymentSource([giwaSepoliaAutoRouteDeployment]),
    factoryProfiles: giwaSepoliaAutoRoutePoolProfiles,
  }
}

export function curveClient(curve: Address) {
  return new AmmoraV4LaunchCurveClient(publicClient, curve, {
    launchFactory: FACTORY,
    feePolicy: FEE_POLICY,
  })
}

export function arlClient(pool: Address) {
  return new DammV2Client(publicClient, pool, 'concentrated', CONC_FACTORY, CONC_MANAGER, arlClientOptions())
}

/** Fresh head, then a fresh client bound to it — the anti-stale-quote discipline. */
export async function freshBlock(): Promise<bigint> {
  return publicClient.getBlockNumber()
}

/** Wait until the RPC head is past `blockNumber` (lagging nodes serve old state). */
export async function waitForHeadPast(blockNumber: bigint, tries = 30, delayMs = 2000) {
  for (let i = 0; i < tries; i++) {
    const head = await publicClient.getBlockNumber()
    if (head > blockNumber + 1n) return head
    await new Promise((r) => setTimeout(r, delayMs))
  }
  return publicClient.getBlockNumber()
}

/** Retry a read a few times — GIWA Sepolia RPC occasionally lags after new blocks. */
export async function withRetry<T>(fn: () => Promise<T>, tries = 4, delayMs = 2500): Promise<T> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      return await fn()
    } catch (e) {
      last = e
      await new Promise((r) => setTimeout(r, delayMs))
    }
  }
  throw last
}


export type DerivedConfig = {
  config: Parameters<typeof planCreateAmmoraV4Config>[2]
  curve: readonly { lowerSqrtPrice: bigint; upperSqrtPrice: bigint; liquidity: bigint }[]
  economics: {
    saleAllocationRaw: bigint
    grossMigrationBaseRaw: bigint
    grossMigrationQuoteRaw: bigint
    migrationQuoteFeeRaw: bigint
    quoteSurplusToProtocolRaw: bigint
    lockedBaseRaw: bigint
    totalSupplyRaw: bigint
  }
}

/**
 * Derive a complete, registry-valid Config from a reviewed template.
 * Same derivation the official guide documents: single-segment curve from the
 * template's start price, migration reserves computed from the post-fee quote,
 * all template fee rates / vesting / LP ratios preserved. Recipients are set
 * by the caller afterwards (configOwner, partnerRecipient, liquidityPartner,
 * leftoverReceiver).
 */
export function deriveConfigFromTemplate(
  template: Awaited<ReturnType<typeof getAmmoraV4ConfigAtBlock>>,
  saleSupply: bigint,
  migrationQuoteThreshold: bigint,
): DerivedConfig {
  if (saleSupply <= 0n || migrationQuoteThreshold <= 0n) {
    throw new Error('Sale supply and quote threshold must be positive')
  }
  if (template.config.migrationMode !== 0) {
    throw new Error('This helper supports concentrated graduation templates only')
  }
  const curve = buildSingleSegmentCurve(
    template.config.startSqrtPrice,
    saleSupply,
    migrationQuoteThreshold,
  )
  const segment = curve[0]
  if (!segment) throw new Error('Single-segment curve construction returned no segment')
  const range = {
    sqrtPriceX64: segment.upperSqrtPrice,
    sqrtMinPriceX64: segment.lowerSqrtPrice,
    sqrtMaxPriceX64: segment.upperSqrtPrice * 2n,
  }
  const quoteFee = migrationQuoteThreshold * BigInt(template.config.migrationQuoteFeeBps) / 10_000n
  const quoteAfterFee = migrationQuoteThreshold - quoteFee
  const destination = concentratedDepositQuote(range, { quoteAmount: quoteAfterFee })
  const vesting = template.config.lockedBaseVesting
  const lockedBase = vesting.cliffUnlockAmount + vesting.amountPerPeriod * BigInt(vesting.numberOfPeriods)
  const config = {
    ...template.config,
    totalSupply: saleSupply + destination.baseAmount + lockedBase,
    migrationQuoteThreshold,
    migrationBaseThreshold: destination.baseAmount,
    postMigrationSqrtMinPrice: range.sqrtMinPriceX64,
    postMigrationSqrtMaxPrice: range.sqrtMaxPriceX64,
    postMigrationLiquidity: destination.liquidity,
  }
  assertAmmoraV4Config(config, curve)
  return {
    config,
    curve,
    economics: {
      saleAllocationRaw: saleSupply,
      grossMigrationBaseRaw: destination.baseAmount,
      grossMigrationQuoteRaw: destination.quoteAmount,
      migrationQuoteFeeRaw: quoteFee,
      quoteSurplusToProtocolRaw: quoteAfterFee - destination.quoteAmount,
      lockedBaseRaw: lockedBase,
      totalSupplyRaw: config.totalSupply,
    },
  }
}

export type TemplateRow = {
  configId: bigint
  configHash: Hex
  enabled: boolean
  owner: Address
  quoteToken: Address
  tokenDecimals: number
  totalSupply: bigint
  migrationMode: number
  migrationQuoteThreshold: bigint
  migrationBaseThreshold: bigint
  poolCreationFee: bigint
}

/** Live template catalog: enabled, WETH-quoted, concentrated, not #6. */
export async function listQualifiedTemplates(limit = 12): Promise<TemplateRow[]> {
  const block = await freshBlock()
  const nextId = await getAmmoraV4NextConfigId(publicClient, REGISTRY, block)
  const rows: TemplateRow[] = []
  for (let id = nextId - 1n; id >= 0n && rows.length < limit; id--) {
    try {
      const snap = await getAmmoraV4ConfigAtBlock(publicClient, REGISTRY, id, block)
      const c = snap.config
      if (!snap.enabled || id === BANNED_TEMPLATE_ID) continue
      if (c.quoteToken.toLowerCase() !== WETH.toLowerCase()) continue
      if (c.migrationMode !== 0) continue
      rows.push({
        configId: id,
        configHash: snap.configHash,
        enabled: snap.enabled,
        owner: snap.identity.owner,
        quoteToken: c.quoteToken,
        tokenDecimals: c.tokenDecimals,
        totalSupply: c.totalSupply,
        migrationMode: c.migrationMode,
        migrationQuoteThreshold: c.migrationQuoteThreshold,
        migrationBaseThreshold: c.migrationBaseThreshold,
        poolCreationFee: c.poolCreationFee,
      })
    } catch {
      // unreadable config — skip
    }
  }
  return rows
}

// --- LaunchCreated event (factory V3 ABI) for the Explorer scan ---
export const LAUNCH_CREATED_TOPIC =
  '0x0d8c51804d67b6aa256e855176d3b6f5d0cc3657138b63947cc9eb5a1908d00a' as Hex

export type LaunchRow = {
  token: Address
  curve: Address
  creator: Address
  configId: bigint
  blockNumber: bigint
  txHash: Hex
}

/** Scan recent blocks for LaunchCreated events (newest first). */
export async function scanRecentLaunches(blocks = 5000): Promise<LaunchRow[]> {
  const head = await freshBlock()
  const from = head > BigInt(blocks) ? head - BigInt(blocks) : 0n
  const logs = await withRetry(() =>
    publicClient.getLogs({
      address: FACTORY,
      event: {
        type: 'event',
        name: 'LaunchCreated',
        inputs: [
          { name: 'token', type: 'address', indexed: true },
          { name: 'curve', type: 'address', indexed: true },
          { name: 'creator', type: 'address', indexed: true },
          { name: 'configId', type: 'uint256', indexed: false },
          { name: 'configHash', type: 'bytes32', indexed: false },
          { name: 'protocolVersion', type: 'uint16', indexed: false },
          { name: 'metadataURI', type: 'string', indexed: false },
        ],
      } as const,
      fromBlock: from,
      toBlock: head,
    }),
  )
  return logs
    .map((l) => ({
      token: l.args.token as Address,
      curve: l.args.curve as Address,
      creator: l.args.creator as Address,
      configId: l.args.configId as bigint,
      blockNumber: l.blockNumber,
      txHash: l.transactionHash,
    }))
    .reverse()
}

