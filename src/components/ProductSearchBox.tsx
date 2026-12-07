'use client';

import React, { useState, useEffect } from 'react';
import { Search, Loader2, Plus, ExternalLink, RefreshCw, AlertCircle, Edit3, Image as ImageIcon, Check } from 'lucide-react';
import { Brand, OfficialProduct, QuotationItem } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { calculateFromDiscount, calculateFromBestPrice } from '@/lib/utils/calculations';

interface ProductSearchBoxProps {
  onAddProduct: (item: QuotationItem) => void;
  onOpenManualModal: (initialModel?: string) => void;
  defaultDiscount?: number;
}

export default function ProductSearchBox({
  onAddProduct,
  onOpenManualModal,
  defaultDiscount = 25,
}: ProductSearchBoxProps) {
  const [modelInput, setModelInput] = useState('');
  const [selectedBrand, setSelectedBrand] = useState<Brand | 'AUTO'>('AUTO');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retrievedProduct, setRetrievedProduct] = useState<OfficialProduct | null>(null);
  const [fromCache, setFromCache] = useState(false);

  // Two-Way Pricing State
  const [mrp, setMrp] = useState<number>(0);
  const [discountPercent, setDiscountPercent] = useState<number>(defaultDiscount);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [bestPrice, setBestPrice] = useState<number>(0);
  const [qty, setQty] = useState<number>(1);

  const handleSearch = async (forceRefresh = false) => {
    const query = modelInput.trim();
    if (!query) {
      setErrorMsg('Please enter a model number (e.g. PNV9B6G20I, EP9B6VG20I, SMS6ZCW37Q).');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setRetrievedProduct(null);

    try {
      const url = `/api/products/search?model=${encodeURIComponent(query)}&brand=${selectedBrand}&refresh=${forceRefresh}`;
      const res = await fetch(url);
      const data = await res.json();

      if (res.ok && data.found && data.product) {
        const prod: OfficialProduct = data.product;
        setRetrievedProduct(prod);
        setFromCache(!!data.fromCache);

        const initialMrp = prod.mrp && prod.mrp > 0 ? prod.mrp : 0;
        setMrp(initialMrp);
        setQty(1);
        setDiscountPercent(defaultDiscount);

        if (initialMrp > 0) {
          const calc = calculateFromDiscount(initialMrp, defaultDiscount, 1);
          setDiscountAmount(calc.discountAmount);
          setBestPrice(calc.bestPrice);
        } else {
          setDiscountAmount(0);
          setBestPrice(0);
        }
      } else {
        setErrorMsg(data.message || 'Product not found on the official Bosch or Siemens website.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to search product from official sources.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSearch();
    }
  };

  // Workflow: User changes MRP
  const handleMrpChange = (val: number) => {
    const cleanMrp = Math.max(0, val);
    setMrp(cleanMrp);
    const calc = calculateFromDiscount(cleanMrp, discountPercent, qty);
    setDiscountAmount(calc.discountAmount);
    setBestPrice(calc.bestPrice);
  };

  // Workflow A: User changes Discount %
  const handleDiscountPercentChange = (val: number) => {
    const cleanPct = Math.max(0, Math.min(100, val));
    setDiscountPercent(cleanPct);
    const calc = calculateFromDiscount(mrp, cleanPct, qty);
    setDiscountAmount(calc.discountAmount);
    setBestPrice(calc.bestPrice);
  };

  // Workflow B: User changes Best Price directly
  const handleBestPriceChange = (val: number) => {
    const cleanBestPrice = Math.max(0, val);
    setBestPrice(cleanBestPrice);
    const calc = calculateFromBestPrice(mrp, cleanBestPrice, qty);
    setDiscountAmount(calc.discountAmount);
    setDiscountPercent(calc.discountPercent);
  };

  const lineTotal = bestPrice * Math.max(1, qty);

  const handleAdd = () => {
    if (!retrievedProduct) return;

    const clientItemId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `item_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

    const item: QuotationItem = {
      id: clientItemId,
      slNo: 1,
      brand: retrievedProduct.brand,
      category: retrievedProduct.category,
      model: retrievedProduct.model,
      productName: retrievedProduct.productName,
      imageUrl: retrievedProduct.imageUrl,
      specifications: retrievedProduct.specifications || [],
      qty: Math.max(1, qty),
      mrp: mrp,
      discountType: 'PERCENTAGE',
      discountValue: discountPercent,
      discountAmount: discountAmount,
      bestPrice: bestPrice,
      totalPrice: lineTotal,
      isManualOverride: true,
      officialUrl: retrievedProduct.officialUrl,
      isManualEntry: retrievedProduct.isManualEntry,
    };

    onAddProduct(item);

    // Reset current search box for next item
    setModelInput('');
    setRetrievedProduct(null);
    setErrorMsg(null);
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded bg-red-50 text-red-600 flex items-center justify-center font-bold">
            <Search className="w-4 h-4" />
          </div>
          <h2 className="font-semibold text-slate-800 text-sm sm:text-base">2. Search &amp; Add Appliance</h2>
        </div>

        <button
          type="button"
          onClick={() => onOpenManualModal(modelInput)}
          className="text-xs text-slate-600 hover:text-slate-900 flex items-center space-x-1 font-medium bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded transition-colors"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Manual Entry Mode</span>
        </button>
      </div>

      {/* Universal Search Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3">
        {/* Brand Selector */}
        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-700 mb-1">Brand</label>
          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value as any)}
            className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900 font-medium"
          >
            <option value="AUTO">Auto Detect (Bosch / Siemens)</option>
            <option value="BOSCH">Bosch Only</option>
            <option value="SIEMENS">Siemens Only</option>
          </select>
        </div>

        {/* Model Number Search Input */}
        <div className="sm:col-span-6">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Model Number <span className="text-slate-400 font-normal">(e.g. PNV9B6G20I, EP9B6VG20I, SMS6ZCW37Q)</span>
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Enter Bosch or Siemens model number..."
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              onKeyDown={handleKeyDown}
              className="w-full px-3 py-2 text-xs sm:text-sm uppercase tracking-wider font-semibold bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900 placeholder:normal-case placeholder:font-normal"
            />
          </div>
        </div>

        {/* Search Action Button */}
        <div className="sm:col-span-3 flex items-end">
          <button
            type="button"
            onClick={() => handleSearch(false)}
            disabled={loading}
            className="w-full flex items-center justify-center space-x-2 py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-md transition-colors disabled:opacity-50 shadow-sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-red-400" />
                <span>Fetching Official Data...</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>SEARCH PRODUCT</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick Example Chips */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <span className="font-medium text-slate-600">Quick Test Models:</span>
        {['PNV9B6G20I', 'DWK98IJ60I', 'BEL554MH2I', 'SMS6ZCW37Q', 'WPG24108IN', 'EP9B6VG20I', 'HB736G1B1'].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setModelInput(m);
            }}
            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono text-[11px] border border-slate-200 transition-colors"
          >
            {m}
          </button>
        ))}
      </div>

      {/* Error / Not Found Message */}
      {errorMsg && (
        <div className="mt-4 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs sm:text-sm text-red-800 flex items-start justify-between">
          <div className="flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900">{errorMsg}</p>
              <p className="text-red-700 text-xs mt-0.5">
                Ensure the model number is spelled correctly, or switch to Manual Entry mode to input custom details.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenManualModal(modelInput)}
            className="ml-3 px-3 py-1 bg-red-600 hover:bg-red-700 text-white font-medium rounded text-xs transition-colors flex-shrink-0 shadow-sm"
          >
            ENTER MANUALLY
          </button>
        </div>
      )}

      {/* Retrieved Official Product Card with Two-Way Editable Pricing */}
      {retrievedProduct && (
        <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Left: Product Image */}
            <div className="md:col-span-3 flex flex-col items-center justify-center bg-white p-2 rounded-md border border-slate-200">
              {retrievedProduct.imageUrl ? (
                <img
                  src={retrievedProduct.imageUrl}
                  alt={retrievedProduct.productName}
                  className="w-full h-36 object-contain"
                />
              ) : (
                <div className="w-full h-36 flex flex-col items-center justify-center text-slate-400">
                  <ImageIcon className="w-8 h-8 mb-1" />
                  <span className="text-xs">No Official Photo</span>
                </div>
              )}
              <div className="mt-1 text-[10px] text-slate-500 font-mono text-center truncate max-w-full">
                {retrievedProduct.model}
              </div>
            </div>

            {/* Middle: Details & Specifications */}
            <div className="md:col-span-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center space-x-2 mb-1.5">
                  <span className="px-2.5 py-0.5 text-[11px] font-extrabold tracking-wider rounded bg-slate-800 text-slate-100 border border-slate-700 shadow-sm uppercase">
                    {retrievedProduct.brand}
                  </span>
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-slate-200 text-slate-800">
                    {retrievedProduct.category}
                  </span>
                  <span className="font-mono font-bold text-xs text-slate-900">
                    {retrievedProduct.model}
                  </span>
                </div>

                <h3 className="font-bold text-slate-900 text-sm leading-snug">
                  {retrievedProduct.productName}
                </h3>

                {retrievedProduct.specifications && retrievedProduct.specifications.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                    {retrievedProduct.specifications.slice(0, 4).map((spec, i) => (
                      <li key={i} className="truncate">
                        • {spec}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Source link & refresh */}
              <div className="mt-3 flex items-center space-x-3 text-[11px] text-slate-500 pt-2 border-t border-slate-200">
                {retrievedProduct.officialUrl && (
                  <a
                    href={retrievedProduct.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center space-x-1 text-blue-600 hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Source: {retrievedProduct.source || 'Official Brand Portal'}</span>
                  </a>
                )}
                {fromCache && (
                  <button
                    type="button"
                    onClick={() => handleSearch(true)}
                    className="flex items-center space-x-1 text-slate-600 hover:text-slate-900 underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Refresh from Official Site</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right: Two-Way Editable Price Card */}
            <div className="md:col-span-4 bg-white p-3.5 rounded-md border border-slate-300 shadow-sm flex flex-col justify-between space-y-3">
              <div className="border-b border-slate-200 pb-1.5 flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900 tracking-wider">PRICE CONFIGURATION</span>
                <span className="text-[10px] text-slate-400 font-medium">Editable by Haritha</span>
              </div>

              <div className="space-y-2 text-xs">
                {(!retrievedProduct.mrp || retrievedProduct.mrp <= 0) && (
                  <div className="p-2 bg-amber-50 border border-amber-300 rounded text-[11px] text-amber-900 font-medium flex items-start space-x-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <span>Official MRP is unavailable on the brand website. Please enter MRP manually below.</span>
                  </div>
                )}

                {/* Editable MRP */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-700 font-semibold">MRP (₹):</label>
                    <span className="text-[10px] text-slate-500">
                      {retrievedProduct.mrp && retrievedProduct.mrp > 0 ? 'Official MRP (Editable)' : 'Manual Entry Required'}
                    </span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-2.5 top-1.5 text-slate-400 font-bold">₹</span>
                    <input
                      type="number"
                      min="0"
                      value={mrp || ''}
                      onChange={(e) => handleMrpChange(parseFloat(e.target.value) || 0)}
                      className="w-full pl-6 pr-3 py-1 text-xs sm:text-sm font-bold bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900"
                      placeholder="0"
                    />
                  </div>
                </div>

                {/* Editable Discount % & Computed Discount Amount */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Discount (%):</label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={discountPercent !== undefined ? discountPercent : ''}
                        onChange={(e) => handleDiscountPercentChange(parseFloat(e.target.value) || 0)}
                        className="w-full pr-6 pl-2 py-1 text-xs sm:text-sm font-bold text-red-600 bg-slate-50 border border-slate-300 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-800"
                      />
                      <span className="absolute right-2 top-1.5 text-slate-400 font-bold text-xs">%</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-500 font-medium mb-1">Discount (₹):</label>
                    <div className="py-1 px-2 text-xs sm:text-sm font-bold text-slate-600 bg-slate-100 border border-slate-200 rounded">
                      {formatINR(discountAmount)}
                    </div>
                  </div>
                </div>

                {/* Editable Best Price */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-900 font-bold">Best Price (₹):</label>
                    <span className="text-[10px] text-emerald-700 font-semibold">Directly Editable</span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-2.5 top-1.5 text-slate-400 font-bold">₹</span>
                    <input
                      type="number"
                      min="0"
                      value={bestPrice || ''}
                      onChange={(e) => handleBestPriceChange(parseFloat(e.target.value) || 0)}
                      className="w-full pl-6 pr-3 py-1 text-xs sm:text-sm font-extrabold text-emerald-800 bg-emerald-50/50 border border-emerald-300 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
                      placeholder="0"
                    />
                  </div>
                </div>

                {/* Quantity */}
                <div className="flex items-center justify-between pt-1">
                  <label className="text-slate-700 font-semibold">Quantity:</label>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-20 px-2 py-1 text-center text-xs font-bold border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
                  />
                </div>

                {/* Line Total */}
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-slate-600 font-bold text-xs">Total for {qty} unit(s):</span>
                  <span className="text-slate-900 font-extrabold text-sm sm:text-base">
                    {formatINR(lineTotal)}
                  </span>
                </div>
              </div>

              {/* Add to Quotation Button */}
              <button
                type="button"
                onClick={handleAdd}
                className="w-full mt-2 py-2 px-3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded transition-colors shadow-sm flex items-center justify-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>ADD TO QUOTATION</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
