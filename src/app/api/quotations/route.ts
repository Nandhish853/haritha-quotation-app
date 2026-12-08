import { NextRequest, NextResponse } from 'next/server';
import {
  createQuotation,
  getAllQuotations,
  getNextQuotationNumber,
  getSettings,
  isValidSalesPersonForStore,
} from '@/lib/db';
import { Quotation, QuotationItem, resolveCanonicalStore } from '@/lib/types';
import { calculateQuotationTotals } from '@/lib/utils/calculations';
import { requireAuth } from '@/lib/auth/serverAuth';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;
    const { user } = auth;

    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q') || undefined;
    const salesPerson = searchParams.get('salesPerson') || undefined;
    const requestedStoreRaw = searchParams.get('storeId') || searchParams.get('store');
    const needsReviewParam = searchParams.get('needsReview') === 'true';

    if (user.role === 'STORE') {
      if (!user.storeId) {
        return NextResponse.json({ error: 'Forbidden: Store assignment missing.' }, { status: 403 });
      }
      if (requestedStoreRaw && requestedStoreRaw.trim()) {
        const requestedStore = resolveCanonicalStore(requestedStoreRaw);
        if (!requestedStore || requestedStore.id !== user.storeId) {
          return NextResponse.json(
            { error: 'Forbidden: Store users cannot access quotations of another store.' },
            { status: 403 }
          );
        }
      }
      if (needsReviewParam) {
        return NextResponse.json(
          { error: 'Forbidden: Administrator access required to review unassigned quotations.' },
          { status: 403 }
        );
      }

      const quotations = getAllQuotations(q, salesPerson, { storeId: user.storeId });
      return NextResponse.json({ quotations });
    }

    // ADMIN role
    let filterStoreId = undefined;
    if (requestedStoreRaw && requestedStoreRaw.trim()) {
      const requestedStore = resolveCanonicalStore(requestedStoreRaw);
      if (!requestedStore) {
        return NextResponse.json({ error: 'Invalid store filter specified.' }, { status: 400 });
      }
      filterStoreId = requestedStore.id;
    }

    const quotations = getAllQuotations(q, salesPerson, {
      storeId: filterStoreId,
      needsReviewOnly: needsReviewParam,
    });
    return NextResponse.json({ quotations });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    if (auth.errorResponse) return auth.errorResponse;
    const { user } = auth;

    const body = await req.json();
    const {
      customer,
      items,
      storeId: rawStoreId,
      store: rawStore,
      salesPersonName: rawSalesPerson,
      quotationCreatedBy: rawCreatedBy,
      referenceArchitectName: rawArchitect,
      nextFollowUpDate: rawFollowUpDate,
      notes: customNotes,
    } = body;

    const clientStoreRaw = (rawStoreId || rawStore || customer?.store || '').trim();
    let canonicalStore = null;

    if (user.role === 'STORE') {
      if (!user.storeId) {
        return NextResponse.json({ error: 'Forbidden: Store assignment missing.' }, { status: 403 });
      }
      if (clientStoreRaw) {
        const parsedClientStore = resolveCanonicalStore(clientStoreRaw);
        if (!parsedClientStore || parsedClientStore.id !== user.storeId) {
          return NextResponse.json(
            { error: 'Forbidden: You cannot create quotations for a different store.' },
            { status: 403 }
          );
        }
      }
      canonicalStore = resolveCanonicalStore(user.storeId);
    } else {
      canonicalStore = resolveCanonicalStore(clientStoreRaw);
    }

    if (!canonicalStore) {
      return NextResponse.json({ error: 'Please select a valid store before generating the quotation.' }, { status: 400 });
    }

    if (!customer || !customer.name || !customer.name.trim()) {
      return NextResponse.json({ error: 'Customer Name is required' }, { status: 400 });
    }

    const salesPersonName = (rawSalesPerson ?? customer?.salesPersonName ?? '').trim();
    if (!salesPersonName) {
      return NextResponse.json({ error: 'Sales Person is required.' }, { status: 400 });
    }

    if (!isValidSalesPersonForStore(canonicalStore.id, salesPersonName)) {
      return NextResponse.json(
        { error: `Forbidden: Sales person "${salesPersonName}" is not assigned to ${canonicalStore.name}.` },
        { status: 403 }
      );
    }

    const store = canonicalStore.name;
    const storeId = canonicalStore.id;
    const quotationCreatedBy = (rawCreatedBy ?? customer?.quotationCreatedBy ?? '').trim();
    const referenceArchitectName = (rawArchitect ?? customer?.referenceArchitectName ?? '').trim();
    const nextFollowUpDate = (rawFollowUpDate ?? customer?.nextFollowUpDate ?? '').trim();

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'At least one product is required' }, { status: 400 });
    }

    const settings = getSettings();
    const quotationNumber = getNextQuotationNumber();
    const quotationId = randomUUID();

    // Process & calculate items respecting user-edited MRP and Best Price
    const processedItems: QuotationItem[] = items.map((item: any, index: number) => {
      const cleanMrp = Math.max(0, Number(item.mrp) || 0);
      const cleanQty = Math.max(1, parseInt(item.qty) || 1);
      
      let bestPrice = cleanMrp;
      if (item.bestPrice !== undefined && item.bestPrice !== null) {
        bestPrice = Math.max(0, Math.round(Number(item.bestPrice)));
      } else if (item.discountValue !== undefined) {
        const pct = Math.max(0, Math.min(100, Number(item.discountValue) || 0));
        bestPrice = Math.max(0, Math.round(cleanMrp * (1 - pct / 100)));
      }

      const discountAmount = Math.max(0, cleanMrp - bestPrice);
      const discountPercent = cleanMrp > 0
        ? Number((((cleanMrp - bestPrice) / cleanMrp) * 100).toFixed(2))
        : 0;
      const totalPrice = bestPrice * cleanQty;

      return {
        id: randomUUID(),
        slNo: index + 1,
        brand: item.brand || 'BOSCH',
        category: item.category || 'HOME APPLIANCE',
        model: item.model || '',
        productName: item.productName || item.model || '',
        imageUrl: item.imageUrl || '',
        specifications: Array.isArray(item.specifications) ? item.specifications : [],
        qty: cleanQty,
        mrp: cleanMrp,
        discountType: 'PERCENTAGE',
        discountValue: discountPercent,
        discountAmount: discountAmount,
        bestPrice: bestPrice,
        totalPrice: totalPrice,
        isManualOverride: true,
        officialUrl: item.officialUrl || '',
        isManualEntry: !!item.isManualEntry,
      };
    });

    const totals = calculateQuotationTotals(processedItems);

    const quotation: Quotation = {
      id: quotationId,
      quotationNumber,
      date: customer.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      storeId,
      store,
      needsStoreReview: false,
      salesPersonName,
      quotationCreatedBy,
      referenceArchitectName,
      nextFollowUpDate,
      customer: {
        name: customer.name.trim(),
        phone: customer.phone ? customer.phone.trim() : '',
        email: customer.email ? customer.email.trim() : '',
        address: customer.address ? customer.address.trim() : '',
        date: customer.date || new Date().toLocaleDateString('en-GB'),
        store,
        salesPersonName,
        quotationCreatedBy,
        referenceArchitectName,
        nextFollowUpDate,
      },
      items: processedItems,
      totalQty: totals.totalQty,
      totalMrp: totals.totalMrp,
      totalDiscount: totals.totalDiscount,
      grandTotal: totals.grandTotal,
      notes: Array.isArray(customNotes) && customNotes.length > 0 ? customNotes : settings.defaultNotes,
      bankDetails: {
        bankName: settings.bankName,
        accountName: settings.accountName,
        accountNumber: settings.accountNumber,
        ifscCode: settings.ifscCode,
        swiftCode: settings.swiftCode,
        branch: settings.branch,
        upiId: settings.upiId,
      },
      companyInfo: {
        companyName: settings.companyName,
        tagline: '',
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        gstNumber: settings.gstNumber,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'New Quotation Shared',
    };

    createQuotation(quotation);

    return NextResponse.json({ success: true, quotation });
  } catch (error: any) {
    console.error('Error creating quotation:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
