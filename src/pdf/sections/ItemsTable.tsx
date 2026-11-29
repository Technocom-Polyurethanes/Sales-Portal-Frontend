import { Fragment } from "react"

import type { OfferDocumentLine } from "../templates/types"

export type ItemsTableProps = {
  headings: {
    item: string
    quantity: string
    rate: string
    amount: string
    packaging: string
  }
  lines: OfferDocumentLine[]
  currency: string
  formatNumber: (value: number) => string
  formatMoney: (value: number) => string
  formatUom: (uom: OfferDocumentLine["uom"]) => string
  /** Hides quantities, amounts and packaging: only material and price per kg remain. */
  priceOnly?: boolean
}

/** Priced materials with their packaging breakdown. */
export default function ItemsTable({
  headings,
  lines,
  currency,
  formatNumber,
  formatMoney,
  formatUom,
  priceOnly = false,
}: ItemsTableProps) {
  // Old documents price everything in kilograms; keep their heading and cells unchanged.
  const perLineUnits = lines.some((line) => line.uom !== "kg")
  const units = new Set(lines.map((line) => line.uom))
  const sharedUom = units.size === 1 ? lines[0]?.uom : undefined
  const quantityUom = sharedUom ?? (perLineUnits ? undefined : "kg")

  return (
    <table className="doc-table doc-items">
      <thead>
        <tr>
          <th scope="col" className="doc-index">
            #
          </th>
          <th scope="col">{headings.item}</th>
          {!priceOnly && (
            <th scope="col" className="doc-num">
              {headings.quantity}
              {quantityUom ? ` (${formatUom(quantityUom)})` : ""}
            </th>
          )}
          <th scope="col" className="doc-num">
            {headings.rate}
            {perLineUnits && sharedUom ? ` / ${formatUom(sharedUom)}` : ""} ({currency})
          </th>
          {!priceOnly && (
            <th scope="col" className="doc-num">
              {headings.amount} ({currency})
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {lines.map((line, index) => (
          <Fragment key={`${line.code}-${index}`}>
            <tr>
              <td className="doc-num doc-index">
                <span className="doc-ltr">{index + 1}</span>
              </td>
              <td>
                <span className="doc-item-name" data-latin>
                  {line.name}
                </span>
              </td>
              {!priceOnly && (
                <td className="doc-num">
                  <span className="doc-ltr">{formatNumber(line.quantity)}</span>
                  {perLineUnits && !sharedUom && (
                    <>
                      {" "}
                      <span>{formatUom(line.uom)}</span>
                    </>
                  )}
                </td>
              )}
              <td className="doc-num">
                <span className="doc-ltr">{formatMoney(line.ratePerKg)}</span>
                {perLineUnits && !sharedUom && (
                  <>
                    {" / "}
                    <span>{formatUom(line.uom)}</span>
                  </>
                )}
              </td>
              {!priceOnly && (
                <td className="doc-num">
                  <span className="doc-ltr">{formatMoney(line.amount)}</span>
                </td>
              )}
            </tr>
            {!priceOnly && line.packagingSummary && (
              <tr className="doc-subrow">
                <td colSpan={5}>
                  <span className="doc-subrow-label">
                    {headings.packaging}:
                  </span>{" "}
                  {line.packagingSummary}
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}
