# USE ME — Page Structure and Content Separation

Status: release-preparation source only. This document describes the page boundaries being enforced in the Release branch. It does not authorize or perform a Production deployment.

## Page ownership map

| Area | Page / route | Only content owned by this page |
|---|---|---|
| Public | Home `/` | Brand introduction, service entry points, categories and current public announcements |
| Public | Shop `/shop` | Live marketplace catalogue, category and stock filters |
| Public | Search & Compare `/search` | Advanced product search, sorting and comparison |
| Public | Product details `/products/:id` | One product, genuine reviews and delivered-product review form |
| Public | Shop profile `/shops/:id` | One approved shop's public profile |
| Public | Offers `/offers` | Owner-published live campaigns and official announcements only |
| Customer | Cart `/cart` | Cart contents and checkout for the selected merchant |
| Customer | Parcel request `/send` | Sender, pickup, receiver, parcel details and draft request |
| Customer | Delivery order `/order/new` | Customer delivery request and relevant distance quote |
| Customer | Wholesale `/wholesale` | B2B / wholesale request and the customer's own requests |
| Customer | Account `/profile` | Sign in, create account, verification, password recovery and sign out |
| Customer | Orders `/orders` | The signed-in customer's own orders and delivery verification |
| Customer | Tracking `/tracking` | The signed-in customer's selected delivery tracking |
| Customer | Notifications `/notifications` | The signed-in user's notifications |
| Customer | Saved products `/saved` | Saved products and recently viewed products |
| Customer | Saved parcel drafts `/activity` | Device-local parcel drafts only; no submitted bookings are implied |
| Customer | Places map `/map` | Customer's saved places and map tools |
| Customer | Help `/help` | Customer support tickets and replies |
| Partner | Shop registration `/register-shop` | Shop application, pickup details and application status; form gated behind sign-in |
| Partner | Seller workspace `/seller` | Partner's own pickup details, product listings and inventory alerts |
| Staff | Team workspace `/team` | Only the content and product-review tools assigned to staff |
| Owner | Owner control `/owner` | Owner-only overview and tabbed orders, shops, catalogue, users, announcements, promotions, finance, B2B, delivery, settings, audit and reports |
| Owner | Dispatch map `/owner/map` | Private Owner dispatch and route planning |
| Owner | Support desk `/owner/support` | Owner-only support and review moderation |
| Legal | `/privacy`, `/terms`, `/delivery-policy`, `/refund-policy` | The corresponding policy only |

## Separation rules

1. The Account page contains authentication only. Shop applications, Seller tools, Staff tools and Owner shortcuts do not belong inside the login form.
2. Shop registration is its own route and its form is shown only after a signed-in account is detected.
3. The Seller workspace does not contain Owner order-management or shop-approval panels. Shop partners must not receive customer order details.
4. Owner orders and shop administration remain in the private Owner workspace.
5. Offers are populated from live Owner-published campaign and announcement containers. Hard-coded illustrative product cards and unverified sample prices are not presented as active offers.
6. The obsolete `/product` placeholder redirects to the Shop. Product detail pages use the UUID-based `/products/:id` route.
7. Customer, Seller, Staff and Owner data access remains enforced by existing authentication, RLS and RPC authorization. Page separation is not a substitute for server-side authorization.
8. Page changes must preserve existing real database data, order workflows, payments, refunds, RBAC, product stock and route behavior.

## Release-source checks

- Authentication page has Sign in, Create account, Forgot Password and the recovery form only.
- Shop registration has a separate sign-in gate and route.
- Seller page has only partner pickup, product and inventory tools.
- Owner order loading targets the Owner page's own order container, not a hidden Seller-page container.
- Offers page has live campaign containers and no hard-coded sample product offers.
- HTML IDs are unique and changed JavaScript files parse successfully.

## Still required before Production

- Visual browser QA at mobile and desktop breakpoints.
- Real test-account checks for registration, verification, sign-in, sign-out and password recovery.
- Role-based QA for Customer, Seller, Staff and Owner using non-production test accounts.
- Verify all page routes, navigation, empty states, loading states and errors.
- Production deployment only after explicit approval and release review.
