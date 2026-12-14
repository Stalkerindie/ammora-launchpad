// The SDK 0.4.2 runtime exports these helpers but its .d.ts omits them.
// Declared here so the app can use named imports (tree-shakeable) instead
// of a namespace import that pulls the whole SDK into the bundle.
import '@ammora-protocol/sdk'

declare module '@ammora-protocol/sdk' {
  export function buildSingleSegmentCurve(
    startSqrtPrice: bigint,
    saleSupply: bigint,
    migrationQuoteThreshold: bigint,
  ): readonly { lowerSqrtPrice: bigint; upperSqrtPrice: bigint; liquidity: bigint }[]
  export function concentratedDepositQuote(
    range: { sqrtPriceX64: bigint; sqrtMinPriceX64: bigint; sqrtMaxPriceX64: bigint },
    params: { quoteAmount: bigint },
  ): { baseAmount: bigint; quoteAmount: bigint; liquidity: bigint }
}
