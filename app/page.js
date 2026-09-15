'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { money, grams } from '@/lib/helpers';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api('/api/dashboard'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });

  return (
    <>
      <div className="brandmark">
        <svg className="knot" viewBox="0 0 24 24" fill="none" stroke="#e8a0a8" strokeWidth="1.6">
          <circle cx="12" cy="12" r="9" />
          <path d="M6 7c4 2.5 6.5 6 8 11M18 7c-3.5 3-5 7-5.5 11M3.5 14.5c5-1 9.5-4 12-8.5" />
        </svg>
        <span>Nidsscrochet</span>
        <small>{today}</small>
      </div>

      <div className="page">
        <div className="page-head">
          <h1>Your basket today</h1>
          <p>Everything you have to hook with, right now.</p>
        </div>

        {error && <div className="notice">{error}</div>}

        {loading && (
          <div className="stack">
            <div className="skeleton" style={{ height: 168 }} />
            <div className="skeleton" />
          </div>
        )}

        {!loading && data && (
          <>
            <section className="hero">
              <p className="hero-label">Yarn left in stock</p>
              <p className="hero-figure">
                {data.yarn.totalGrams.toLocaleString('en-IN')}
                <em>g</em>
              </p>
              <div className="hero-meta">
                <span className="pill">
                  <strong>{data.yarn.entries}</strong> yarns
                </span>
                <span className="pill">
                  <strong>{data.yarn.types}</strong> types
                </span>
                <span className="pill">
                  <strong>{data.yarn.lowStock}</strong> under 50 g
                </span>
              </div>
            </section>

            {data.yarn.top.length > 0 && (
              <>
                <h2 className="section-title">Most yarn left</h2>
                <div className="card">
                  <div className="bars">
                    {data.yarn.top.map((yarn) => (
                      <div className="bar-row" key={yarn.id}>
                        <div className="bar-head">
                          <span>
                            {yarn.name} · {yarn.color}
                          </span>
                          <span>{grams(yarn.quantity)}</span>
                        </div>
                        <div className="bar-track">
                          <div
                            className="bar-fill"
                            style={{
                              width:
                                Math.max(
                                  4,
                                  (yarn.quantity / Math.max(1, data.yarn.top[0].quantity)) * 100
                                ) + '%',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <h2 className="section-title">Materials</h2>
            <div className="tiles">
              <div className="tile">
                <p className="tile-label">Kinds</p>
                <p className="tile-value">{data.materials.entries}</p>
              </div>
              <div className="tile">
                <p className="tile-label">Pieces</p>
                <p className="tile-value">{data.materials.units.toLocaleString('en-IN')}</p>
              </div>
            </div>

            <h2 className="section-title">Products</h2>
            <div className="tiles">
              <div className="tile">
                <p className="tile-label">Made</p>
                <p className="tile-value">{data.products.total}</p>
              </div>
              <div className="tile">
                <p className="tile-label">Yarn used</p>
                <p className="tile-value">{data.products.yarnUsed.toLocaleString('en-IN')}</p>
                <p className="tile-note">grams</p>
              </div>
              <div className="tile">
                <p className="tile-label">Hours hooked</p>
                <p className="tile-value">{data.products.hours.toLocaleString('en-IN')}</p>
              </div>
            </div>

            <h2 className="section-title">Made recently</h2>
            {data.products.recent.length === 0 ? (
              <div className="empty">
                <h3>No products yet</h3>
                <p>Add your first finished piece and its yarn comes straight out of stock.</p>
                <Link href="/products" className="btn btn-primary btn-block">
                  Add a product
                </Link>
              </div>
            ) : (
              <div className="stack">
                {data.products.recent.map((product) => (
                  <div className="item" key={product.id}>
                    <div className="item-top">
                      <div>
                        <h3 className="item-name">{product.name}</h3>
                        <p className="item-sub">
                          {product.yarnName} · {grams(product.yarnQuantityUsed)} · {product.hours} h
                        </p>
                      </div>
                      <span className="tag">{money(product.yarnCost)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <h2 className="section-title">What it is worth</h2>
            <div className="card stack">
              <div className="bar-head">
                <span>Yarn in stock</span>
                <span>{money(data.yarn.value)}</span>
              </div>
              <div className="bar-head">
                <span>Materials in stock</span>
                <span>{money(data.materials.value)}</span>
              </div>
              <div className="bar-head">
                <span>Yarn used in products</span>
                <span>{money(data.products.yarnCost)}</span>
              </div>
              <div className="bar-head" style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}>
                <span style={{ fontWeight: 600 }}>Stock on hand</span>
                <span style={{ fontWeight: 600, color: 'var(--ink)' }}>
                  {money(data.yarn.value + data.materials.value)}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
