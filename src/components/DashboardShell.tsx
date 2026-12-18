'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useState } from 'react';

type NavItem = {
  href: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
};

const NAV_ITEMS: NavItem[] = [
  {
    href: '/',
    label: 'ภาพรวม',
    subtitle: 'สถิติและแผนที่รถเรียลไทม์',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" />
      </svg>
    ),
  },
  {
    href: '/routes',
    label: 'จัดการสายรถและเส้นทาง',
    subtitle: 'ตั้งค่าสายรถ จุดจอด และลำดับ',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l5.447 2.724A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
      </svg>
    ),
  },
  {
    href: '/drivers',
    label: 'ควบคุมคนขับและรถ',
    subtitle: 'อนุมัติบัญชี ผูกรถ และสายรถ',
    icon: (
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === '/' ? pathname === '/' : pathname.startsWith(item.href),
    ) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Subtle test-mode banner */}
      <div className="border-b border-amber-200/80 bg-amber-50/90 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
          โหมดทดสอบ — ยังไม่เปิดระบบล็อกอินเจ้าหน้าที่
        </span>
      </div>

      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col border-r border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white font-bold shadow-sm">
                ส
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-slate-900">
                  SONGTAEW CHIANGMAI
                </h1>
                <p className="text-xs text-slate-500">ระบบจัดการเดินรถ • เจ้าหน้าที่สหกรณ์</p>
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-1.5 px-3 py-4">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-start gap-3 rounded-xl px-3.5 py-3 transition-colors ${
                    active
                      ? 'bg-teal-50 text-teal-900 ring-1 ring-teal-200'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  <span
                    className={`mt-0.5 shrink-0 ${
                      active ? 'text-teal-700' : 'text-slate-400'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{item.label}</div>
                    <div className="text-xs text-slate-500">{item.subtitle}</div>
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>เชื่อมต่อฐานข้อมูล Supabase</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              ข้อมูลอัปเดตเชื่อมโยงกับแอปผู้โดยสาร/คนขับแบบ Realtime
            </p>
          </div>
        </aside>

        {/* Mobile Top Navigation */}
        <header className="border-b border-slate-200 bg-white lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-sm font-bold text-white">
                ส
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  SONGTAEW CHIANGMAI
                </div>
                <div className="text-[11px] text-slate-500">{currentNav.label}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {mobileMenuOpen ? 'ปิดเมนู' : 'เมนู'}
            </button>
          </div>

          {mobileMenuOpen && (
            <nav className="border-t border-slate-100 bg-slate-50/70 px-3 py-2 space-y-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                      active
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}
        </header>

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          <div className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
