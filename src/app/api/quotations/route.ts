import { NextRequest, NextResponse } from 'next/server';
import {
  createQuotation,
  getAllQuotations,
  getNextQuotationNumber,
  getSettings,
  isValidSalesPersonForStore,
  resolveStoreInput,
} from '@/lib/db';
import { Quotation, QuotationItem } from '@/lib/types';
import { calculateQuotationTotals } from '@/lib/utils/calculations';
import { canAccessStore, getAuthorizedStoreIds, requireAuth } from '@/lib/auth/serverAuth';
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
    const statusParam = searchParams.get('status') || undefined;
    const dateFrom = searchParams.get('dateFrom') || undefined;
    const dateTo = searchParams.get('dateTo') || undefined;

    if (user.role === 'STORE') {
      if (!user.storeId) {
        return NextResponse.json({ error: 'Forbidden: Store assignment missing.' }, { status: 403 });
      }
      if (requestedStoreRaw && requestedStoreRaw.trim()) {
        const requestedStore = await resolveStoreInput(requestedStoreRaw);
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

      const quotations = await getAllQuotations(q, salesPerson, {
        storeId: user.storeId,
        status: statusParam,
        dateFrom,
        dateTo,
      });
      return NextResponse.json({ quotations });
    }

    // ADMIN or SUPER_ADMIN role
    const authorizedStoreIds = getAuthorizedStoreIds(user);
    let filterStoreId = undefined;
    if (requestedStoreRaw && requestedStoreRaw.trim()) {
      const requestedStore = await resolveStoreInput(requestedStoreRaw);
      if (!requestedStore) {
        return NextResponse.json({ error: 'Invalid store filter specified.' }, { status: 400 });
      }
      if (!canAccessStore(user, requestedStore.id)) {
        return NextResponse.json(
          { error: 'Forbidden: You are not assigned to this store.' },
          { status: 403 }
        );
      }
      filterStoreId = requestedStore.id;
    }

    if (needsReviewParam && authorizedStoreIds !== null) {
      return NextResponse.json(
        { error: 'Forbidden: Unassigned store review requires global administrator access.' },
        { status: 403 }
      );
    }

    const quotations = await getAllQuotations(q, salesPerson, {
      storeId: filterStoreId,
      storeIds: !filterStoreId ? authorizedStoreIds : undefined,
      needsReviewOnly: needsReviewParam,
      status: statusParam,
      dateFrom,
      dateTo,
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
        const parsedClientStore = await resolveStoreInput(clientStoreRaw);
        if (!parsedClientStore || parsedClientStore.id !== user.storeId) {
          return NextResponse.json(
            { error: 'Forbidden: You cannot create quotations for a different store.' },
            { status: 403 }
          );
        }
      }
      canonicalStore = await resolveStoreInput(user.storeId);
    } else {
      canonicalStore = await resolveStoreInput(clientStoreRaw);
      if (canonicalStore && !canAccessStore(user, canonicalStore.id)) {
        return NextResponse.json(
          { error: 'Forbidden: You are not assigned to create quotations for this store.' },
          { status: 403 }
        );
      }
    }

    if (!canonicalStore) {
      return NextResponse.json({ error: 'Please select a valid store before generating the quotation.' }, { status: 400 });
    }
    if (canonicalStore.isActive === false) {
      return NextResponse.json(
        { error: `Store "${canonicalStore.name}" is deactivated and cannot create new quotations.` },
        { status: 403 }
      );
    }

    if (!customer || !customer.name || !customer.name.trim()) {
      return NextResponse.json({ error: 'Customer Name is required' }, { status: 400 });
    }

    const salesPersonName = (rawSalesPerson ?? customer?.salesPersonName ?? '').trim();
    if (!salesPersonName) {
      return NextResponse.json({ error: 'Sales Person is required.' }, { status: 400 });
    }

    if (!(await isValidSalesPersonForStore(canonicalStore.id, salesPersonName))) {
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

    const settings = await getSettings();
    const quotationNumber = await getNextQuotationNumber();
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

    const savedQuotation = await createQuotation(quotation);

    return NextResponse.json({ success: true, quotation: savedQuotation });
  } catch (error: any) {
    console.error('Error creating quotation:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
