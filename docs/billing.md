# Billing development and launch status

This is an unfinished billing integration, not a production launch. No real payment, refund, provider configuration or subscription was created by this milestone. Razorpay, UPI-specific integration and international merchant eligibility are not implemented. The payment-provider interface currently has only a Stripe adapter.

## Local configuration

- `FOUNDER_USER_ID`: the database ID of the founder's administrator account. With no matching configured administrator, the business dashboard, CSV export and price changes are unavailable. This is an account identifier, not a password; keep it in server configuration.
- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`: provider credentials. Use test-mode credentials for development and keep secrets on the server. `APP_URL` must be the trusted public application origin used for checkout and portal return links.
- `BILLING_ENABLED=true` and `PUBLIC_PRICING_APPROVED=true` are both required to start checkout. At least one course must be published, and the plan's stored provider price ID, amount, currency and billing interval must match the active provider price. The provider portal also needs to be configured in Stripe for the actions the customer is meant to use.
- `BILLING_ALLOW_LIVE=true` is an additional live-mode gate and must remain unset until the founder has authorised launch. Never use a live key as a substitute for approval. The example configuration leaves billing and live charging disabled.
- `STRIPE_PRICE_MONTHLY` and `STRIPE_PRICE_ANNUAL` are used by existing configuration diagnostics. The actual checkout price ID comes from the plan record in the administrator dashboard; keep the provider and plan values consistent. Prices currently assume two decimal minor units, so currencies with other exponents need additional implementation and tests before use.

## What works locally

Checkout creates a pending local subscription before the hosted session; a redirect alone does not grant access. Subscription events must pass the existing provider webhook checks and match the configured test/live environment. Applying a matched event reserves its event ID and updates subscription state in one transaction; duplicate events do not reapply it, and strictly older provider timestamps cannot reverse a newer recorded event. Events with the same timestamp and events created before this change still need provider reconciliation. A failed payment suspends access rather than implementing a grace period. A valid future period end is required for premium access.

The customer's management and cancellation controls open the provider portal when configured. The application displays cancellation only after a confirmed event. Closing a plan to new sales does not end an existing paid period. Refunds, receipts, settlement and tax accounting are not implemented in the local application.

The founder-only dashboard and CSV contain local, projected subscription estimates, not actual cash received. Test and live records cannot yet be distinguished in financial reporting. There is no reliable ledger for collected payments, refunds, fees, taxes, settlements, operating expenditure or AI costs. Existing agent metrics access is read-only and separately scoped; it is not an approval to take financial actions.

## Before accepting payments

Complete real sandbox checkout, provider signature and retry testing with test credentials; reconcile unordered, simultaneous and unmatched events; prevent concurrent duplicate checkouts; implement resubscription, plan changes and provider-backed cancellations and receipts end to end; add refunds with founder approval, a real transaction ledger, cost limits and regional tax/currency handling; validate licensing, parental safeguards, data deletion, legal terms, privacy and refund policies with appropriate professionals; and complete a security review. Do not enable live billing until these steps and founder approval are complete.
