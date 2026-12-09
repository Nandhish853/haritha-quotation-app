'use client';

import React from 'react';
import { User, Phone, MapPin, Calendar, Building2, Briefcase, UserCheck, Compass, CalendarClock, Lock } from 'lucide-react';
import { AuthUser, CustomerDetails, SalesPerson } from '@/lib/types';
import { useStores } from './useStores';

interface CustomerFormProps {
  customer: CustomerDetails;
  onChange: (updated: CustomerDetails) => void;
  quotationNumber?: string;
  user?: AuthUser | null;
  salesPersons?: SalesPerson[];
  loadingSalesPersons?: boolean;
}

export default function CustomerForm({
  customer,
  onChange,
  quotationNumber,
  user,
  salesPersons = [],
  loadingSalesPersons = false,
}: CustomerFormProps) {
  const isStoreLocked = user?.role === 'STORE';
  const availableStores = useStores(!!user && !isStoreLocked);

  const handleChange = (field: keyof CustomerDetails, value: string) => {
    if (field === 'store' && isStoreLocked) return;
    onChange({
      ...customer,
      [field]: value,
    });
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded bg-slate-100 flex items-center justify-center text-slate-700">
            <User className="w-4 h-4" />
          </div>
          <h2 className="font-semibold text-slate-800 text-sm sm:text-base">1. Customer &amp; Store Information</h2>
        </div>
        {quotationNumber && (
          <div className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700 border border-slate-200">
            Next Quotation No: <span className="text-red-600">{quotationNumber}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Store Selection (Locked for Store Users, All 5 for Admin) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Store Location <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              {isStoreLocked ? <Lock className="w-3.5 h-3.5 text-emerald-600" /> : <Building2 className="w-3.5 h-3.5" />}
            </div>
            <select
              aria-label="Store Location"
              value={isStoreLocked && user?.storeName ? user.storeName : customer.store || ''}
              onChange={(e) => handleChange('store', e.target.value)}
              disabled={isStoreLocked}
              className={`w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm border rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 font-bold ${
                isStoreLocked
                  ? 'bg-emerald-50/70 border-emerald-300 text-emerald-900 cursor-not-allowed'
                  : customer.store
                    ? 'bg-slate-50 border-slate-300 text-slate-900'
                    : 'bg-red-50/50 border-red-300 text-red-600'
              }`}
              required
            >
              {!isStoreLocked && <option value="">Select Store ▼</option>}
              {availableStores.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Store-Specific Sales Person Dropdown (Before Customer Name) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Sales Person Name <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <Briefcase className="w-3.5 h-3.5" />
            </div>
            <select
              aria-label="Sales Person Name"
              value={customer.salesPersonName || ''}
              onChange={(e) => handleChange('salesPersonName', e.target.value)}
              disabled={loadingSalesPersons || (!customer.store && !isStoreLocked)}
              className={`w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm border rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 font-medium ${
                customer.salesPersonName
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
              required
            >
              <option value="">
                {loadingSalesPersons
                  ? 'Loading sales persons...'
                  : !customer.store && !isStoreLocked
                    ? 'Select Store first ▼'
                    : salesPersons.length === 0
                      ? 'No sales persons assigned'
                      : 'Select Sales Person ▼'}
              </option>
              {salesPersons.map((sp) => (
                <option key={sp.id} value={sp.name}>
                  {sp.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quotation Created By (After Sales Person Name, Before Customer Name) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Quotation Created By <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              placeholder="e.g. Staff / Employee Name"
              value={customer.quotationCreatedBy || ''}
              onChange={(e) => handleChange('quotationCreatedBy', e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 focus:border-slate-800 font-medium text-slate-900"
              required
            />
          </div>
        </div>

        {/* Customer Name (Required) */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Customer Name <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <User className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              placeholder="e.g. Rajesh Sharma"
              value={customer.name}
              onChange={(e) => handleChange('name', e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 focus:border-slate-800 font-medium text-slate-900"
              required
            />
          </div>
        </div>

        {/* Phone */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <Phone className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              placeholder="e.g. +91 98480 99999"
              value={customer.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 focus:border-slate-800 text-slate-900"
            />
          </div>
        </div>

        {/* Quotation Date */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Quotation Date</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              placeholder="DD/MM/YYYY"
              value={customer.date}
              onChange={(e) => handleChange('date', e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 focus:border-slate-800 text-slate-900"
            />
          </div>
        </div>

        {/* Address / Location */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Address / City</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <MapPin className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              placeholder="e.g. Whitefield"
              value={customer.address}
              onChange={(e) => handleChange('address', e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 focus:border-slate-800 text-slate-900"
            />
          </div>
        </div>

        {/* Reference Architect Name (Optional) */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Reference Architect Name <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <Compass className="w-3.5 h-3.5" />
            </div>
            <input
              type="text"
              placeholder="e.g. Studio Design"
              value={customer.referenceArchitectName || ''}
              onChange={(e) => handleChange('referenceArchitectName', e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 focus:border-slate-800 text-slate-900"
            />
          </div>
        </div>

        {/* Next Follow-up Date (Optional) */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Next Follow-up Date <span className="text-slate-400 font-normal">(Optional)</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-slate-400">
              <CalendarClock className="w-3.5 h-3.5" />
            </div>
            <input
              type="date"
              value={customer.nextFollowUpDate || ''}
              onChange={(e) => handleChange('nextFollowUpDate', e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 focus:border-slate-800 text-slate-900"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
