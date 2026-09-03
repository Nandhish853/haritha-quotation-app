# 🏢 Haritha Enterprises — Professional Quotation Generator & Appliance Catalog

[![Live Production](https://img.shields.io/badge/Live%20Demo-Vercel%20Production-success?style=for-the-badge&logo=vercel)](https://haritha-quotation-app.vercel.app/)
[![Next.js 14](https://img.shields.io/badge/Next.js-14.2-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![SQLite](https://img.shields.io/badge/SQLite-Database-003B57?style=for-the-badge&logo=sqlite)](https://www.sqlite.org/)

An enterprise-grade quotation generator and product catalog platform engineered for **Haritha Enterprises** (Authorized Bosch & Siemens Home Appliances Dealership in Bangalore).

🔗 **Live Production URL**: [https://haritha-quotation-app.vercel.app/](https://haritha-quotation-app.vercel.app/)

---

## 🌟 Key Features

### 🏬 Multi-Store Quotation Management
- Supports multi-branch retail operations across Bangalore:
  - **Whitefield**
  - **Battarahalli**
  - **Basavanagudi**
- Dynamically validates and stamps store location across UI, live PDF preview, generated A4 PDF binaries, and searchable quotation history.

### 🔍 Real-Time Bosch & Siemens Product Search & Scraping
- Live lookup engine for Bosch and Siemens home appliances (Hobs, Ovens, Microwaves, Dishwashers, Hoods, Refrigerators, Washing Machines).
- Automatic extraction of:
  - Official high-resolution product photography
  - Specifications and model numbers (e.g. `BEL554MH2I`, `PNV9B6G20I`)
  - Official MRPs in Indian Rupees (`₹`)
- Local LRU caching layer with stale-while-revalidate for instantaneous autocomplete.

### 🧮 Two-Way Reciprocal Dynamic Pricing Engine
- Seamless mathematical synchronization:
  - Edit **MRP** ➔ Automatically adjusts Best Price based on discount percentage.
  - Edit **Discount %** ➔ Automatically recalculates Best Price and total line items.
  - Edit **Best Price** directly ➔ Instantly calculates exact discount percentage and discount savings.
- Supports multi-product line items with independent quantity multipliers and dynamic Indian currency (`₹`) formatting.

### 📄 Pixel-Perfect A4 Vector PDF Generation
- **Dual PDF Engine**:
  - **Headless Chrome (Puppeteer)** for local vector rendering.
  - **jsPDF + AutoTable** vector engine with embedded **NotoSans Unicode fonts** for serverless Linux runtimes (Vercel).
- **A4 Print-Ready Layout**:
  - Strictly constrained to 194mm printable width with 8mm margins.
  - Exact column proportions (SL, Brand, Category, Model, Image, Specifications, Qty, MRP, Best Price, Total).
  - Indian currency number formatting with continuous typography (`₹1,79,990`, `₹1,59,992`).
  - Automated Grand Total calculation and English "Amount in Words" conversion.
  - Structured bank details box (IDFC FIRST) and 9-point terms & conditions.

### 🗄️ Quotation History & Duplication Workflow
- Persistent SQLite storage for generated quotations.
- Real-time search by customer name, quotation number, and store.
- One-click duplication to rapidly clone past quotations for repeat customers or revised proposals.

---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend Framework** | [Next.js 14](https://nextjs.org/) (App Router, Server Actions, React 18) |
| **Language** | [TypeScript](https://www.typescriptlang.org/) (Strict Mode) |
| **Styling** | [Tailwind CSS](https://tailwindcss.com/) with Lucide Icons |
| **Database** | [SQLite](https://www.sqlite.org/) via `better-sqlite3` |
| **PDF Generation** | [Puppeteer-Core](https://pptr.dev/) & [jsPDF](https://github.com/parallax/jsPDF) + `jspdf-autotable` |
| **Image Processing** | [Sharp](https://sharp.pixelplumbing.com/) (WebP to PNG base64 conversion) |
| **Deployment** | [Vercel](https://vercel.com/) Production Serverless Platform |

---

## 🚀 Getting Started Locally

### Prerequisites
- Node.js 18.x or higher
- npm / yarn / pnpm

### 1. Clone the repository
```bash
git clone https://github.com/Nandhish853/haritha-quotation-app.git
cd haritha-quotation-app
```

### 2. Install dependencies
```bash
npm install
```

### 3. Run development server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Build for production
```bash
npm run build
npm start
```

---

## 🧪 Automated Testing

Run the included verification test suites:

```bash
# Test store selection & headers across all 3 stores
npx -y tsx scripts/test_store_selection.ts

# Test two-way pricing and PDF generation
npx -y tsx scripts/test_pricing_and_header.ts

# Test all API endpoints and HTTP routes
node scripts/test_http.js
```

---

## 👤 Author

**Nandhish**
- GitHub: [@Nandhish853](https://github.com/Nandhish853)
- Live Project: [https://haritha-quotation-app.vercel.app/](https://haritha-quotation-app.vercel.app/)
