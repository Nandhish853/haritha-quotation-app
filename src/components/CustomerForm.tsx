'use client';

import React from 'react';
import { User, Phone, MapPin, Mail, Calendar } from 'lucide-react';
import { CustomerDetails } from '@/lib/types';

interface CustomerFormProps {
  customer: CustomerDetails;
  onChange: (updated: CustomerDetails) => void;
  quotationNumber?: string;
}

export default function CustomerForm({ customer, onChange, quotationNumber }: CustomerFormProps) {
  const handleChange = (field: keyof CustomerDetails, value: string) => {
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
          <h2 className="font-semibold text-slate-800 text-sm sm:text-base">1. Customer Information</h2>
        </div>
        {quotationNumber && (
          <div className="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700 border border-slate-200">
            Next Quotation No: <span className="text-red-600">{quotationNumber}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
              placeholder="e.g. Vijayawada"
              value={customer.address}
              onChange={(e) => handleChange('address', e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-800 focus:border-slate-800 text-slate-900"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
