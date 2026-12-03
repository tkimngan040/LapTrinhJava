# 10. Kiosk and Customer Orders

## Scope

The customer kiosk at `/kiosk/{deviceId}` uses the backend menu, order, and
order-status APIs. The route parameter is the machine's backend
`deviceIdentity` (device ID), rather than a display code or database machine ID.

## Kiosk API

| Operation                          | Endpoint                                  |
|:-----------------------------------|:------------------------------------------|
| Load the machine menu              | `GET /api/kiosk/machines/{deviceId}/menu` |
| Create an order                    | `POST /api/kiosk/orders`                  |
| Read order/payment/dispense status | `GET /api/kiosk/orders/{orderId}/status`  |
| Cancel an unpaid order             | `POST /api/kiosk/orders/{orderId}/cancel` |

These customer endpoints do not require a JWT. Administrative APIs remain
authenticated. The backend decides slot availability, price, order expiry,
payment state, and dispense outcome; the frontend does not submit a price or
mark an order as paid or dispensed.

## Implemented flow

1. The kiosk loads the menu for the route's `deviceId` and displays only the
   returned slots and prices. Unavailable slots cannot be selected.
2. Selecting a slot calls `POST /api/kiosk/orders` with only `deviceId` and
   `slotNumber`. The returned order ID, price, currency, expiry, and QR content
   are displayed.
3. While the order is non-terminal, the page polls its backend status every
   two seconds. Payment confirmation and dispense completion are displayed
   only after the backend reports those states.
4. A customer can cancel a pending order through the cancel endpoint. Terminal
   states, including `DISPENSED`, `FAILED`, `UNCERTAIN`, `CANCELLED`, and
   `EXPIRED`, stop status polling and show the backend's failure reason when
   present.
5. API failures are shown in the kiosk instead of falling back to fixture data.

The QR code encodes the exact `qrContent` returned by the backend. The current
backend returns a `scentstation://pay/{paymentRef}` value for its provider
placeholder; this is not itself a live bank/provider payment integration.
Production payment confirmation is expected from the provider's signed,
server-to-server webhook. The browser does not call the payment webhook or
contain its signing secret.

## Development payment simulation

The backend's `/api/dev/payments/simulate` endpoint is available only when the
fake-payment provider is enabled. The kiosk shows its simulation button only
when the frontend is explicitly built with
`NEXT_PUBLIC_ENABLE_FAKE_PAYMENTS=true`. The variable is unset in normal
customer/production builds. The button calls the development endpoint with
the payment reference parsed from the server-provided QR content; it does not
call the webhook directly.

## Limitations

The kiosk renders the product name, notes, image URL, price, availability, and
slot number supplied by the backend. Brand associations, stock quantities,
customer-selected payment-provider methods, fault injection, spray countdowns,
and shared localStorage order records are not provided by this API and are not
invented by the kiosk. Actual hardware dispensing is reflected only when the
device workflow updates the backend order state.

TypeScript, targeted ESLint, and diff-format checks passed for the kiosk
integration. Live end-to-end testing against the backend, a payment provider,
and physical dispensing hardware has not been performed.
