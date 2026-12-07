'use client';

import React, { useState, useEffect } from 'react';
import { X, Edit3, Plus, AlertTriangle } from 'lucide-react';
import { Brand, QuotationItem } from '@/lib/types';
import { calculateItemPricing } from '@/lib/utils/calculations';
import { formatINR } from '@/lib/utils/currency';

interface ManualProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddManualProduct: (item: QuotationItem) => void;
  initialModel?: string;
  defaultDiscount?: number;
}

export default function ManualProductModal({
  isOpen,
  onClose,
  onAddManualProduct,
  initialModel = '',
  defaultDiscount = 25,
}: ManualProductModalProps) {
  const [brand, setBrand] = useState<Brand>('BOSCH');
  const [category, setCategory] = useState('HOB');
  const [model, setModel] = useState(initialModel);
  const [productName, setProductName] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [mrp, setMrp] = useState<number>(0);
  const [qty, setQty] = useState<number>(1);
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState<number>(defaultDiscount);

  useEffect(() => {
    if (initialModel) {
      setModel(initialModel.toUpperCase());
    }
  }, [initialModel]);

  if (!isOpen) return null;

  const pricing = calculateItemPricing(mrp, discountType, discountValue, qty);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!model.trim() || !productName.trim()) {
      alert('Please fill Model and Product Name.');
      return;
    }

    const specsArray = specifications
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const clientItemId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `item_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

    const item: QuotationItem = {
      id: clientItemId,
      slNo: 1,
      brand,
      category: category.toUpperCase(),
      model: model.trim().toUpperCase(),
      productName: productName.trim(),
      imageUrl: imageUrl.trim(),
      specifications: specsArray,
      qty: Math.max(1, qty),
      mrp: mrp || 0,
      discountType,
      discountValue: discountValue || 0,
      discountAmount: pricing.discountAmount,
      bestPrice: pricing.bestPrice,
      totalPrice: pricing.totalPrice,
      isManualOverride: false,
      isManualEntry: true,
    };

    onAddManualProduct(item);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-lg border border-slate-200 shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded bg-amber-100 text-amber-800 flex items-center justify-center">
              <Edit3 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">Manual Appliance Entry</h3>
              <span className="text-[10px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                MANUAL ENTRY MODE
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notice */}
        <div className="p-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 text-amber-700 flex-shrink-0" />
          <span>This item will be recorded as a manual entry and will not overwrite official website data.</span>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Brand */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Brand</label>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value as any)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
              >
                <option value="BOSCH">BOSCH</option>
                <option value="SIEMENS">SIEMENS</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. HOB, HOOD, OVEN"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800 uppercase"
                required
              />
            </div>

            {/* Model Number */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Model Number *</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. PNV9B6G20I"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800 uppercase font-mono font-bold"
                required
              />
            </div>
          </div>

          {/* Product Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product Title / Description *</label>
            <input
              type="text"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="e.g. Series 6 Gas hob 90 cm Tempered glass, Black"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
              required
            />
          </div>

          {/* Specifications (Multline) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Specifications (1 bullet per line)
            </label>
            <textarea
              rows={3}
              value={specifications}
              onChange={(e) => setSpecifications(e.target.value)}
              placeholder="e.g.&#10;• 90 cm Tempered Glass Surface&#10;• 5 Flame Power Burner&#10;• Cast Iron Pan Supports"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
            />
          </div>

          {/* Image URL */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Image URL (Optional)</label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
            />
          </div>

          {/* Pricing Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 rounded border border-slate-200">
            {/* MRP */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">MRP (₹) *</label>
              <input
                type="number"
                min="0"
                value={mrp}
                onChange={(e) => setMrp(parseFloat(e.target.value) || 0)}
                placeholder="78990"
                className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
                required
              />
            </div>

            {/* Quantity */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
              <input
                type="number"
                min="1"
                value={qty}
                onChange={(e) => setQty(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-800"
              />
            </div>

            {/* Discount */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Discount</label>
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setDiscountType('PERCENTAGE')}
                  className={`px-1.5 py-1 text-xs font-bold rounded ${
                    discountType === 'PERCENTAGE' ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('FIXED')}
                  className={`px-1.5 py-1 text-xs font-bold rounded ${
                    discountType === 'FIXED' ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  ₹
                </button>
                <input
                  type="number"
                  min="0"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(parseFloat(e.target.value) || 0)}
                  className="w-full px-2 py-1 text-right text-xs font-bold border border-slate-300 rounded text-red-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Pricing Preview */}
          <div className="flex items-center justify-between text-xs font-semibold px-3 py-2 bg-slate-100 rounded text-slate-800">
            <span>Unit Best Price: {formatINR(pricing.bestPrice)}</span>
            <span className="text-red-700 font-bold">Line Total: {formatINR(pricing.totalPrice)}</span>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded flex items-center space-x-1 transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Manual Item</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
