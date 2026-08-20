'use client';

import React, { useState, useEffect } from 'react';
import Navigation from '@/components/Navigation';
import { OfficialProduct } from '@/lib/types';
import { formatINR } from '@/lib/utils/currency';
import { Database, RefreshCw, Search, ExternalLink, Image as ImageIcon, CheckCircle2, Loader2 } from 'lucide-react';

export default function ProductCachePage() {
  const [products, setProducts] = useState<OfficialProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [refreshingModel, setRefreshingModel] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchCache();
  }, []);

  const fetchCache = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/products/cache');
      const data = await res.json();
      if (data.products) {
        setProducts(data.products);
      }
    } catch (e) {
      console.error('Error loading cache:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshModel = async (model: string, brand: string) => {
    setRefreshingModel(model);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/products/cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, brand }),
      });
      const data = await res.json();
      if (data.success && data.product) {
        setStatusMsg(`Successfully refreshed official data for ${model}`);
        fetchCache();
      } else {
        alert(data.message || 'Could not refresh product from official website.');
      }
    } catch (err: any) {
      alert(err.message || 'Error refreshing product');
    } finally {
      setRefreshingModel(null);
    }
  };

  const filtered = products.filter((p) => {
    const q = search.toLowerCase();
    return (
      p.model.toLowerCase().includes(q) ||
      p.productName.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-900">
      <Navigation />

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h1 className="font-bold text-slate-900 text-lg">Product Cache & Official Source Sync</h1>
              <p className="text-xs text-slate-500">
                Manage cached Bosch & Siemens product data, specifications, images, and prices.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchCache}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload Cache</span>
            </button>
          </div>

          {statusMsg && (
            <div className="mt-3 p-2.5 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-medium rounded flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* Search Filter */}
          <div className="mt-4 relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter cached appliances by model (e.g. PNV9B6G20I), category, or title..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 text-slate-900"
            />
          </div>
        </div>

        {/* Cache List */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-red-600 mb-2" />
              <span className="text-xs">Loading cached appliances...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-slate-500">
              <Database className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <h3 className="font-semibold text-slate-700 text-sm sm:text-base">No Products in Cache</h3>
              <p className="text-xs text-slate-400 mt-1">
                {search ? 'No cached products match your search.' : 'Search for any appliance on the New Quotation page to automatically cache official data.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white font-semibold text-[11px] uppercase tracking-wider">
                    <th className="py-3 px-3 w-16 text-center">Brand</th>
                    <th className="py-3 px-3 w-28 text-center">Model</th>
                    <th className="py-3 px-3 w-20 text-center">Image</th>
                    <th className="py-3 px-3 min-w-[200px]">Product Name & Category</th>
                    <th className="py-3 px-3 text-right w-24">Official MRP</th>
                    <th className="py-3 px-3 text-center w-36">Last Updated</th>
                    <th className="py-3 px-3 text-center w-32">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((p) => (
                    <tr key={p.model} className="hover:bg-slate-50/80 transition-colors">
                      {/* Brand */}
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.5 text-[10px] font-bold rounded ${
                            p.brand === 'BOSCH' ? 'bg-red-100 text-red-800' : 'bg-cyan-100 text-cyan-900'
                          }`}
                        >
                          {p.brand}
                        </span>
                      </td>

                      {/* Model */}
                      <td className="py-3 px-3 text-center font-mono font-bold text-slate-900 text-xs">
                        {p.model}
                      </td>

                      {/* Image */}
                      <td className="py-3 px-3 text-center">
                        <div className="w-12 h-12 mx-auto bg-white p-1 rounded border border-slate-200 flex items-center justify-center">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt={p.productName} className="max-w-full max-h-full object-contain" />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-slate-300" />
                          )}
                        </div>
                      </td>

                      {/* Product Name & Category */}
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{p.productName}</div>
                        <div className="text-[11px] text-slate-500 font-medium">{p.category}</div>
                        {p.officialUrl && (
                          <a
                            href={p.officialUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center space-x-1 text-[10px] text-blue-600 hover:underline mt-0.5"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            <span>Official Page</span>
                          </a>
                        )}
                      </td>

                      {/* Official MRP */}
                      <td className="py-3 px-3 text-right font-bold text-slate-900">
                        {formatINR(p.mrp)}
                      </td>

                      {/* Last Updated */}
                      <td className="py-3 px-3 text-center text-slate-500 text-[11px] whitespace-nowrap">
                        {new Date(p.lastUpdated).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRefreshModel(p.model, p.brand)}
                          disabled={refreshingModel === p.model}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold rounded flex items-center space-x-1 mx-auto transition-colors disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${refreshingModel === p.model ? 'animate-spin text-red-600' : ''}`} />
                          <span>Refresh</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
