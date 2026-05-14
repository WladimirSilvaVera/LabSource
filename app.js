// Destructuring de React global para que useState, useEffect, etc. funcionen
const { useState, useEffect, useRef, useMemo } = React;
// Los iconos vienen del wrapper lucideReact (definido en icon-wrapper.js)
const {
  Camera, Plus, Search, Package, FlaskConical, TestTubes, Wrench, Boxes,
  AlertTriangle, Calendar, TrendingDown, TrendingUp, Edit3, Trash2, X,
  ChevronRight, Home, BarChart3, Download, ArrowDown, ArrowUp, Clock,
  ScanLine, ImageIcon, Check, Loader2
} = lucideReact;

// ============== PALETA ==============
const C = {
  bg: '#0E1414',
  surface: '#1A2122',
  surfaceLight: '#252D2E',
  border: '#2F3839',
  text: '#E8E6E1',
  textDim: '#8A908F',
  accent: '#6FCF97',       // verde laboratorio
  accentDark: '#3D9E68',
  warn: '#E6A23C',
  danger: '#E55B5B',
  info: '#4A9EFF',
};

// ============== CATEGORÍAS ==============
const CATEGORIES = {
  reactivo: { label: 'Reactivo', icon: FlaskConical, color: '#6FCF97' },
  medio:    { label: 'Medio de cultivo', icon: TestTubes, color: '#9B7FE6' },
  equipo:   { label: 'Equipo', icon: Wrench, color: '#4A9EFF' },
  insumo:   { label: 'Insumo', icon: Boxes, color: '#E6A23C' },
};

const UNITS = ['g', 'mg', 'kg', 'mL', 'L', 'µL', 'unidades', 'cajas', 'frascos', 'placas'];

// ============== APP PRINCIPAL ==============
function App() {
  const [view, setView] = useState('home');
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [scanResult, setScanResult] = useState(null);
  const [toast, setToast] = useState(null);

  // ===== Persistencia =====
  useEffect(() => {
    try {
      const r = localStorage.getItem('labstock_items');
      if (r) setItems(JSON.parse(r));
    } catch {}
    try {
      const h = localStorage.getItem('labstock_history');
      if (h) setHistory(JSON.parse(h));
    } catch {}
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    try { localStorage.setItem('labstock_items', JSON.stringify(items)); } catch {}
  }, [items, isLoaded]);
  useEffect(() => {
    if (!isLoaded) return;
    try { localStorage.setItem('labstock_history', JSON.stringify(history)); } catch {}
  }, [history, isLoaded]);

  const showToast = (text, type = 'ok') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  };

  // ===== Lógica de scan =====
  const handleScanResult = (barcode, photo) => {
    const existing = items.find(it => it.barcode && it.barcode === barcode);
    if (existing) {
      setScanResult({ item: existing, photo, isExisting: true });
    } else {
      // Ítem nuevo: ir directo al formulario
      setEditingItem({ barcode, photo });
      setView('edit');
    }
  };

  // ===== Movimientos =====
  const addStock = (itemId, amount, note) => {
    const item = items.find(i => i.id === itemId);
    if (!item) return;
    const newQty = (parseFloat(item.quantity) || 0) + parseFloat(amount);
    setItems(items.map(i => i.id === itemId ? { ...i, quantity: newQty } : i));
    setHistory([{
      id: `h${Date.now()}`,
      itemId, itemName: item.name,
      type: 'in', amount: parseFloat(amount), unit: item.unit,
      note: note || '', timestamp: Date.now(),
    }, ...history]);
    showToast(`+${amount} ${item.unit} agregados a ${item.name}`, 'ok');
  };

  const useStock = (itemId, amount, note) => {
    const item = items.find(i => i.id === itemId);
    if (!item) return;
    const current = parseFloat(item.quantity) || 0;
    if (parseFloat(amount) > current) {
      showToast(`Stock insuficiente. Disponible: ${current} ${item.unit}`, 'danger');
      return false;
    }
    const newQty = current - parseFloat(amount);
    setItems(items.map(i => i.id === itemId ? { ...i, quantity: newQty } : i));
    setHistory([{
      id: `h${Date.now()}`,
      itemId, itemName: item.name,
      type: 'out', amount: parseFloat(amount), unit: item.unit,
      note: note || '', timestamp: Date.now(),
    }, ...history]);
    showToast(`-${amount} ${item.unit} usados de ${item.name}`, 'ok');
    return true;
  };

  const saveItem = (data) => {
    if (data.id) {
      // editando
      setItems(items.map(i => i.id === data.id ? { ...i, ...data } : i));
      showToast('Ítem actualizado', 'ok');
    } else {
      // nuevo
      const newItem = {
        ...data,
        id: `i${Date.now()}`,
        createdAt: Date.now(),
      };
      setItems([...items, newItem]);
      setHistory([{
        id: `h${Date.now()}`,
        itemId: newItem.id, itemName: newItem.name,
        type: 'create', amount: parseFloat(newItem.quantity) || 0, unit: newItem.unit,
        note: 'Alta inicial en inventario', timestamp: Date.now(),
      }, ...history]);
      showToast(`${newItem.name} agregado al inventario`, 'ok');
    }
    setEditingItem(null);
    setView('inventory');
  };

  const deleteItem = (itemId) => {
    if (!confirm('¿Eliminar este ítem del inventario? El historial se conservará.')) return;
    setItems(items.filter(i => i.id !== itemId));
    setSelectedItem(null);
    setView('inventory');
    showToast('Ítem eliminado', 'ok');
  };

  // ===== KPIs derivados =====
  const stats = useMemo(() => {
    const lowStock = items.filter(i => {
      const q = parseFloat(i.quantity) || 0;
      const min = parseFloat(i.minStock) || 0;
      return min > 0 && q <= min;
    });
    const today = new Date();
    today.setHours(0,0,0,0);
    const in30days = new Date(today);
    in30days.setDate(in30days.getDate() + 30);

    const expiring = items.filter(i => {
      if (!i.expiry) return false;
      const exp = new Date(i.expiry);
      return exp <= in30days;
    });

    const expired = items.filter(i => {
      if (!i.expiry) return false;
      return new Date(i.expiry) < today;
    });

    return { lowStock, expiring, expired };
  }, [items]);

  if (!isLoaded) {
    return (
      <div style={{
        minHeight: '100vh',
        background: C.bg,
        color: C.text,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: '"Inter", system-ui, sans-serif',
      }}>
        <Loader2 size={32} style={{ animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin { from{transform:rotate(0)} to{transform:rotate(360deg)} }`}</style>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: C.bg,
      color: C.text,
      fontFamily: '"Inter", -apple-system, system-ui, sans-serif',
      paddingBottom: '90px', // espacio para nav inferior
      position: 'relative',
    }}>
      {/* Header */}
      <header style={{
        padding: '16px 18px 14px',
        borderBottom: `1px solid ${C.border}`,
        background: C.surface,
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '32px', height: '32px',
            background: C.accent,
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <FlaskConical size={18} color={C.bg} strokeWidth={2.5} />
          </div>
          <div>
            <h1 style={{
              margin: 0,
              fontSize: '17px',
              fontWeight: 700,
              letterSpacing: '-0.01em',
            }}>LabStock</h1>
            <p style={{
              margin: 0,
              fontSize: '11px',
              color: C.textDim,
              fontFamily: '"JetBrains Mono", monospace',
              letterSpacing: '0.04em',
            }}>INVENTARIO DE LABORATORIO</p>
          </div>
        </div>
      </header>

      {/* Contenido */}
      <main style={{ padding: '18px' }}>
        {view === 'home' && (
          <HomeView
            items={items}
            stats={stats}
            history={history}
            onGoTo={setView}
            onSelectItem={(it) => { setSelectedItem(it); setView('detail'); }}
          />
        )}
        {view === 'inventory' && (
          <InventoryView
            items={items}
            stats={stats}
            onSelectItem={(it) => { setSelectedItem(it); setView('detail'); }}
            onAdd={() => { setEditingItem({}); setView('edit'); }}
          />
        )}
        {view === 'scan' && (
          <ScanView
            onResult={handleScanResult}
            onCancel={() => setView('home')}
            onManualAdd={() => { setEditingItem({}); setView('edit'); }}
          />
        )}
        {view === 'edit' && (
          <EditItemView
            initial={editingItem}
            onSave={saveItem}
            onCancel={() => { setEditingItem(null); setView('inventory'); }}
          />
        )}
        {view === 'detail' && selectedItem && (
          <ItemDetailView
            item={items.find(i => i.id === selectedItem.id) || selectedItem}
            history={history.filter(h => h.itemId === selectedItem.id)}
            onBack={() => setView('inventory')}
            onEdit={() => { setEditingItem(selectedItem); setView('edit'); }}
            onDelete={() => deleteItem(selectedItem.id)}
            onAddStock={addStock}
            onUseStock={useStock}
          />
        )}
        {view === 'reports' && (
          <ReportsView items={items} history={history} stats={stats} />
        )}
      </main>

      {/* Modal de Scan result */}
      {scanResult && (
        <ScanResultModal
          result={scanResult}
          onClose={() => setScanResult(null)}
          onIncoming={(amount, note) => {
            addStock(scanResult.item.id, amount, note || 'Vía escaneo');
            setScanResult(null);
          }}
          onOutgoing={(amount, note) => {
            const ok = useStock(scanResult.item.id, amount, note || 'Vía escaneo');
            if (ok) setScanResult(null);
          }}
        />
      )}

      {/* Bottom Nav */}
      <nav style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        background: C.surface,
        borderTop: `1px solid ${C.border}`,
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr) auto',
        zIndex: 50,
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}>
        <NavBtn icon={Home} label="Inicio" active={view === 'home'} onClick={() => setView('home')} />
        <NavBtn icon={Package} label="Inventario" active={view === 'inventory'} onClick={() => setView('inventory')} />
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setView('scan')}
            style={{
              position: 'absolute',
              top: '-22px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '58px',
              height: '58px',
              borderRadius: '50%',
              background: C.accent,
              border: `4px solid ${C.bg}`,
              color: C.bg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              boxShadow: '0 4px 16px rgba(111,207,151,0.35)',
            }}
          >
            <ScanLine size={26} strokeWidth={2.5} />
          </button>
          <div style={{ height: '64px' }} />
        </div>
        <NavBtn icon={BarChart3} label="Reportes" active={view === 'reports'} onClick={() => setView('reports')} />
        <NavBtn icon={Plus} label="Nuevo" active={false} onClick={() => { setEditingItem({}); setView('edit'); }} />
      </nav>

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed',
          top: '70px',
          left: '50%',
          transform: 'translateX(-50%)',
          background: toast.type === 'danger' ? C.danger : toast.type === 'warn' ? C.warn : C.accent,
          color: C.bg,
          padding: '10px 18px',
          borderRadius: '24px',
          fontSize: '13px',
          fontWeight: 600,
          boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
          maxWidth: '90%',
          textAlign: 'center',
          zIndex: 100,
        }}>{toast.text}</div>
      )}
    </div>
  );
}

// ============== HOME ==============
function HomeView({ items, stats, history, onGoTo, onSelectItem }) {
  const recentHistory = history.slice(0, 5);

  return (
    <div>
      {/* Saludo */}
      <div style={{ marginBottom: '20px' }}>
        <p style={{
          margin: 0,
          fontSize: '12px',
          color: C.textDim,
          fontFamily: '"JetBrains Mono", monospace',
          letterSpacing: '0.05em',
        }}>{new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</p>
        <h2 style={{
          margin: '4px 0 0',
          fontSize: '22px',
          fontWeight: 700,
          letterSpacing: '-0.01em',
        }}>Estado del inventario</h2>
      </div>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '18px' }}>
        <KPIBox label="Ítems totales" value={items.length} color={C.accent} />
        <KPIBox label="Movimientos" value={history.length} color={C.info} sub="histórico" />
      </div>

      {/* Alertas */}
      {(stats.expired.length > 0 || stats.lowStock.length > 0 || stats.expiring.length > 0) && (
        <div style={{ marginBottom: '20px' }}>
          <SectionHeader title="Alertas" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {stats.expired.length > 0 && (
              <AlertCard
                icon={Calendar}
                color={C.danger}
                title={`${stats.expired.length} ítem${stats.expired.length > 1 ? 's' : ''} vencido${stats.expired.length > 1 ? 's' : ''}`}
                subtitle={stats.expired.slice(0, 2).map(i => i.name).join(', ') + (stats.expired.length > 2 ? '...' : '')}
                onClick={() => onSelectItem(stats.expired[0])}
              />
            )}
            {stats.lowStock.length > 0 && (
              <AlertCard
                icon={TrendingDown}
                color={C.warn}
                title={`${stats.lowStock.length} ítem${stats.lowStock.length > 1 ? 's' : ''} con stock bajo`}
                subtitle={stats.lowStock.slice(0, 2).map(i => `${i.name} (${i.quantity} ${i.unit})`).join(', ') + (stats.lowStock.length > 2 ? '...' : '')}
                onClick={() => onSelectItem(stats.lowStock[0])}
              />
            )}
            {stats.expiring.length > 0 && (
              <AlertCard
                icon={Clock}
                color={C.warn}
                title={`${stats.expiring.length} ítem${stats.expiring.length > 1 ? 's' : ''} próximo${stats.expiring.length > 1 ? 's' : ''} a vencer`}
                subtitle={stats.expiring.slice(0, 2).map(i => `${i.name} (${i.expiry})`).join(', ') + (stats.expiring.length > 2 ? '...' : '')}
                onClick={() => onSelectItem(stats.expiring[0])}
              />
            )}
          </div>
        </div>
      )}

      {/* Acceso rápido por categoría */}
      <SectionHeader title="Por categoría" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '20px' }}>
        {Object.entries(CATEGORIES).map(([key, cat]) => {
          const count = items.filter(i => i.category === key).length;
          const Icon = cat.icon;
          return (
            <button
              key={key}
              onClick={() => onGoTo('inventory')}
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderRadius: '10px',
                padding: '14px',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <Icon size={20} color={cat.color} />
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: C.text }}>{cat.label}</div>
                <div style={{ fontSize: '11px', color: C.textDim, marginTop: '2px' }}>{count} ítem{count !== 1 ? 's' : ''}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Movimientos recientes */}
      {recentHistory.length > 0 && (
        <>
          <SectionHeader title="Movimientos recientes" />
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: '10px', overflow: 'hidden' }}>
            {recentHistory.map((h, i) => (
              <div key={h.id} style={{
                padding: '12px 14px',
                borderBottom: i < recentHistory.length - 1 ? `1px solid ${C.border}` : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}>
                <div style={{
                  width: '32px', height: '32px',
                  borderRadius: '8px',
                  background: h.type === 'in' || h.type === 'create' ? 'rgba(111,207,151,0.15)' : 'rgba(229,91,91,0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  {h.type === 'in' || h.type === 'create' ? (
                    <ArrowUp size={16} color={C.accent} />
                  ) : (
                    <ArrowDown size={16} color={C.danger} />
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {h.itemName}
                  </div>
                  <div style={{ fontSize: '11px', color: C.textDim }}>
                    {h.type === 'in' ? '+' : h.type === 'create' ? '★ ' : '−'}{h.amount} {h.unit}
                    {' · '}
                    {new Date(h.timestamp).toLocaleDateString('es-CL')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {items.length === 0 && (
        <div style={{
          marginTop: '20px',
          padding: '32px 20px',
          background: C.surface,
          border: `1px dashed ${C.border}`,
          borderRadius: '10px',
          textAlign: 'center',
        }}>
          <Package size={32} color={C.textDim} style={{ margin: '0 auto 12px' }} />
          <p style={{ margin: 0, color: C.textDim, fontSize: '13px' }}>
            Aún no hay ítems en tu inventario.<br />
            Usa el botón <ScanLine size={12} style={{ verticalAlign: 'middle' }} /> para escanear o + para agregar manualmente.
          </p>
        </div>
      )}
    </div>
  );
}

// ============== INVENTORY ==============
function InventoryView({ items, stats, onSelectItem, onAdd }) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    let res = items;
    if (filter !== 'all') res = res.filter(i => i.category === filter);
    if (search.trim()) {
      const s = search.toLowerCase();
      res = res.filter(i =>
        (i.name || '').toLowerCase().includes(s) ||
        (i.brand || '').toLowerCase().includes(s) ||
        (i.location || '').toLowerCase().includes(s) ||
        (i.barcode || '').includes(s)
      );
    }
    return res;
  }, [items, filter, search]);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '16px' }}>
        <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700, letterSpacing: '-0.01em' }}>Inventario</h2>
        <span style={{ fontSize: '12px', color: C.textDim, fontFamily: '"JetBrains Mono", monospace' }}>{filtered.length} ítem{filtered.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Búsqueda */}
      <div style={{ position: 'relative', marginBottom: '12px' }}>
        <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: C.textDim }} />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar por nombre, marca, ubicación..."
          style={{
            width: '100%',
            padding: '11px 12px 11px 38px',
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: '10px',
            color: C.text,
            fontSize: '14px',
            fontFamily: 'inherit',
            boxSizing: 'border-box',
            outline: 'none',
          }}
        />
      </div>

      {/* Filtros de categoría */}
      <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', marginBottom: '16px', paddingBottom: '4px' }}>
        <FilterChip label="Todo" active={filter === 'all'} onClick={() => setFilter('all')} count={items.length} />
        {Object.entries(CATEGORIES).map(([key, cat]) => {
          const count = items.filter(i => i.category === key).length;
          return (
            <FilterChip
              key={key}
              label={cat.label}
              active={filter === key}
              onClick={() => setFilter(key)}
              count={count}
              color={cat.color}
            />
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div style={{
          padding: '40px 20px',
          background: C.surface,
          border: `1px dashed ${C.border}`,
          borderRadius: '10px',
          textAlign: 'center',
          color: C.textDim,
          fontSize: '13px',
        }}>
          {search || filter !== 'all'
            ? 'Sin resultados con esos filtros'
            : 'Aún no hay ítems en esta categoría'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {filtered.map(item => (
            <ItemRow key={item.id} item={item} onClick={() => onSelectItem(item)} stats={stats} />
          ))}
        </div>
      )}
    </div>
  );
}

function ItemRow({ item, onClick, stats }) {
  const cat = CATEGORIES[item.category] || CATEGORIES.reactivo;
  const Icon = cat.icon;
  const qty = parseFloat(item.quantity) || 0;
  const minStock = parseFloat(item.minStock) || 0;
  const isLow = minStock > 0 && qty <= minStock;
  const isExpired = stats.expired.includes(item);
  const isExpiring = stats.expiring.includes(item) && !isExpired;

  return (
    <button
      onClick={onClick}
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderLeft: `3px solid ${isExpired ? C.danger : isLow || isExpiring ? C.warn : cat.color}`,
        borderRadius: '10px',
        padding: '12px 14px',
        textAlign: 'left',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        color: C.text,
        fontFamily: 'inherit',
      }}
    >
      <div style={{
        width: '40px', height: '40px',
        borderRadius: '8px',
        background: item.photo ? 'transparent' : `${cat.color}25`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
      }}>
        {item.photo ? (
          <img src={item.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <Icon size={20} color={cat.color} />
        )}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '14px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {item.name}
        </div>
        <div style={{ fontSize: '11px', color: C.textDim, marginTop: '2px' }}>
          {item.brand && <span>{item.brand} · </span>}
          <span style={{ fontFamily: '"JetBrains Mono", monospace' }}>
            {qty} {item.unit}
          </span>
          {item.location && <span> · {item.location}</span>}
        </div>
        {(isExpired || isLow || isExpiring) && (
          <div style={{ fontSize: '10px', marginTop: '4px', color: isExpired ? C.danger : C.warn, fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangle size={11} />
            {isExpired ? 'VENCIDO' : isLow && isExpiring ? 'Stock bajo · Por vencer' : isLow ? 'Stock bajo' : 'Por vencer'}
          </div>
        )}
      </div>
      <ChevronRight size={16} color={C.textDim} />
    </button>
  );
}

// ============== SCAN ==============
function ScanView({ onResult, onCancel, onManualAdd }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [error, setError] = useState(null);
  const [detected, setDetected] = useState(null);
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [supportsBarcode, setSupportsBarcode] = useState(false);
  const detectionInterval = useRef(null);

  useEffect(() => {
    const hasBarcodeDetector = 'BarcodeDetector' in window;
    setSupportsBarcode(hasBarcodeDetector);

    (async () => {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        setStream(mediaStream);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      } catch (e) {
        setError('No se pudo acceder a la cámara. Verifica los permisos del navegador.');
      }
    })();

    return () => {
      if (detectionInterval.current) clearInterval(detectionInterval.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (stream) stream.getTracks().forEach(t => t.stop());
    };
  }, [stream]);

  useEffect(() => {
    if (!stream || !supportsBarcode || detected) return;
    try {
      const detector = new window.BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'qr_code', 'upc_a', 'upc_e', 'codabar', 'itf']
      });
      detectionInterval.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState !== 4) return;
        try {
          const barcodes = await detector.detect(videoRef.current);
          if (barcodes.length > 0) {
            setDetected(barcodes[0].rawValue);
            if (detectionInterval.current) clearInterval(detectionInterval.current);
            // vibración si está disponible
            if (navigator.vibrate) navigator.vibrate(150);
          }
        } catch (err) {
          // silenciar errores de detección frame por frame
        }
      }, 400);
    } catch (e) {
      // ignorar
    }
    return () => {
      if (detectionInterval.current) clearInterval(detectionInterval.current);
    };
  }, [stream, supportsBarcode, detected]);

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return null;
    const v = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(v, 0, 0);
    // Reducir tamaño para no inflar storage
    const scaled = document.createElement('canvas');
    const maxW = 480;
    const ratio = Math.min(1, maxW / canvas.width);
    scaled.width = canvas.width * ratio;
    scaled.height = canvas.height * ratio;
    scaled.getContext('2d').drawImage(canvas, 0, 0, scaled.width, scaled.height);
    return scaled.toDataURL('image/jpeg', 0.65);
  };

  const handleConfirm = () => {
    const photo = capturePhoto();
    setCapturedPhoto(photo);
    onResult(detected, photo);
  };

  const handlePhotoOnly = () => {
    const photo = capturePhoto();
    setCapturedPhoto(photo);
    onResult(null, photo);
  };

  if (error) {
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700 }}>Escanear</h2>
          <button onClick={onCancel} style={iconBtn}><X size={20} color={C.text} /></button>
        </div>
        <div style={{
          padding: '32px 20px',
          background: C.surface,
          border: `1px solid ${C.danger}`,
          borderRadius: '10px',
          textAlign: 'center',
        }}>
          <AlertTriangle size={28} color={C.danger} style={{ margin: '0 auto 10px' }} />
          <p style={{ margin: '0 0 14px', fontSize: '13px' }}>{error}</p>
          <button
            onClick={onManualAdd}
            style={{
              background: C.accent,
              color: C.bg,
              border: 'none',
              padding: '10px 18px',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >Agregar manualmente</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
        <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700 }}>Escanear envase</h2>
        <button onClick={onCancel} style={iconBtn}><X size={20} color={C.text} /></button>
      </div>

      {/* Vista de cámara */}
      <div style={{
        position: 'relative',
        background: '#000',
        borderRadius: '14px',
        overflow: 'hidden',
        aspectRatio: '3/4',
        marginBottom: '16px',
        border: `1px solid ${C.border}`,
      }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        <canvas ref={canvasRef} style={{ display: 'none' }} />

        {/* Overlay de marco */}
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '70%',
          aspectRatio: '4/3',
          border: `2px solid ${detected ? C.accent : 'rgba(255,255,255,0.7)'}`,
          borderRadius: '8px',
          pointerEvents: 'none',
          boxShadow: detected ? `0 0 0 9999px rgba(0,0,0,0.4), 0 0 20px ${C.accent}` : '0 0 0 9999px rgba(0,0,0,0.4)',
          transition: 'all 0.2s',
        }} />

        {/* Indicador de detección */}
        {detected && (
          <div style={{
            position: 'absolute',
            bottom: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: C.accent,
            color: C.bg,
            padding: '8px 14px',
            borderRadius: '20px',
            fontSize: '12px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}>
            <Check size={14} /> Código detectado
          </div>
        )}

        {/* Indicador de búsqueda */}
        {!detected && supportsBarcode && (
          <div style={{
            position: 'absolute',
            top: '14px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(0,0,0,0.6)',
            color: 'white',
            padding: '6px 12px',
            borderRadius: '14px',
            fontSize: '11px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}>
            <ScanLine size={12} /> Buscando código de barras...
          </div>
        )}

        {!supportsBarcode && (
          <div style={{
            position: 'absolute',
            top: '14px',
            left: '14px',
            right: '14px',
            background: 'rgba(0,0,0,0.7)',
            color: C.warn,
            padding: '8px 12px',
            borderRadius: '8px',
            fontSize: '11px',
            textAlign: 'center',
          }}>
            Este navegador no detecta códigos de barras automáticamente. Toma la foto y registra manualmente.
          </div>
        )}
      </div>

      {/* Código detectado */}
      {detected && (
        <div style={{
          background: C.surface,
          border: `1px solid ${C.accent}`,
          borderRadius: '10px',
          padding: '12px 14px',
          marginBottom: '14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ fontSize: '11px', color: C.textDim, fontFamily: '"JetBrains Mono", monospace', letterSpacing: '0.05em' }}>CÓDIGO DETECTADO</div>
            <div style={{ fontSize: '15px', fontWeight: 600, fontFamily: '"JetBrains Mono", monospace', marginTop: '2px' }}>{detected}</div>
          </div>
        </div>
      )}

      {/* Botones de acción */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {detected && (
          <button onClick={handleConfirm} style={primaryBtn}>
            <Check size={18} /> Confirmar y continuar
          </button>
        )}
        <button onClick={handlePhotoOnly} style={detected ? secondaryBtn : primaryBtn}>
          <ImageIcon size={18} /> {detected ? 'Solo capturar foto' : 'Capturar foto y registrar manualmente'}
        </button>
        <button onClick={onCancel} style={ghostBtn}>Cancelar</button>
      </div>
    </div>
  );
}

// ============== SCAN RESULT MODAL ==============
function ScanResultModal({ result, onClose, onIncoming, onOutgoing }) {
  const [mode, setMode] = useState(null); // 'in' o 'out'
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const item = result.item;
  const cat = CATEGORIES[item.category] || CATEGORIES.reactivo;

  return (
    <div style={modalBackdrop} onClick={onClose}>
      <div style={modalSheet} onClick={e => e.stopPropagation()}>
        <div style={{ width: '36px', height: '4px', background: C.border, borderRadius: '2px', margin: '0 auto 14px' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          {item.photo ? (
            <img src={item.photo} alt="" style={{ width: '52px', height: '52px', borderRadius: '8px', objectFit: 'cover' }} />
          ) : (
            <div style={{
              width: '52px', height: '52px',
              borderRadius: '8px',
              background: `${cat.color}25`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <cat.icon size={24} color={cat.color} />
            </div>
          )}
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '11px', color: C.accent, fontWeight: 700, letterSpacing: '0.04em' }}>✓ ÍTEM RECONOCIDO</div>
            <div style={{ fontSize: '17px', fontWeight: 700, marginTop: '2px' }}>{item.name}</div>
            <div style={{ fontSize: '12px', color: C.textDim, fontFamily: '"JetBrains Mono", monospace' }}>
              Stock actual: {item.quantity} {item.unit}
            </div>
          </div>
        </div>

        {!mode ? (
          <>
            <p style={{ fontSize: '13px', color: C.textDim, marginBottom: '14px' }}>¿Qué deseas registrar?</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <button onClick={() => setMode('in')} style={{
                background: 'rgba(111,207,151,0.12)',
                border: `1px solid ${C.accent}`,
                borderRadius: '12px',
                padding: '20px 14px',
                color: C.accent,
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '14px',
                fontWeight: 600,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}>
                <ArrowUp size={26} />
                Incorporación
                <span style={{ fontSize: '11px', fontWeight: 400, color: C.textDim }}>+ al stock</span>
              </button>
              <button onClick={() => setMode('out')} style={{
                background: 'rgba(229,91,91,0.12)',
                border: `1px solid ${C.danger}`,
                borderRadius: '12px',
                padding: '20px 14px',
                color: C.danger,
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '14px',
                fontWeight: 600,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
              }}>
                <ArrowDown size={26} />
                Uso
                <span style={{ fontSize: '11px', fontWeight: 400, color: C.textDim }}>− del stock</span>
              </button>
            </div>
            <button onClick={onClose} style={{ ...ghostBtn, marginTop: '14px', width: '100%' }}>Cancelar</button>
          </>
        ) : (
          <>
            <div style={{ marginBottom: '14px' }}>
              <Label>Cantidad a {mode === 'in' ? 'incorporar' : 'usar'} ({item.unit})</Label>
              <input
                type="number"
                step="any"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="0"
                autoFocus
                style={inputStyle}
              />
            </div>
            <div style={{ marginBottom: '16px' }}>
              <Label>Nota (opcional)</Label>
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={mode === 'in' ? 'Ej: Compra OC-2024-15' : 'Ej: Práctica de microbiología'}
                style={inputStyle}
              />
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setMode(null)} style={{ ...ghostBtn, flex: 1 }}>Atrás</button>
              <button
                onClick={() => {
                  if (!amount || parseFloat(amount) <= 0) return;
                  if (mode === 'in') onIncoming(amount, note);
                  else onOutgoing(amount, note);
                }}
                style={{ ...primaryBtn, flex: 2, background: mode === 'in' ? C.accent : C.danger, color: C.bg }}
              >
                Confirmar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ============== EDIT ITEM ==============
function EditItemView({ initial, onSave, onCancel }) {
  const [data, setData] = useState({
    name: '', category: 'reactivo', brand: '', barcode: '',
    quantity: '', unit: 'g', minStock: '', location: '',
    expiry: '', notes: '', photo: '', ...initial,
  });

  const update = (k, v) => setData({ ...data, [k]: v });

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      // Reescalar
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 480;
        const ratio = Math.min(1, maxW / img.width);
        canvas.width = img.width * ratio;
        canvas.height = img.height * ratio;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        update('photo', canvas.toDataURL('image/jpeg', 0.65));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  const canSave = data.name && data.category && data.unit;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
        <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700 }}>
          {data.id ? 'Editar ítem' : 'Nuevo ítem'}
        </h2>
        <button onClick={onCancel} style={iconBtn}><X size={20} color={C.text} /></button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Foto */}
        <div>
          <Label>Foto del envase</Label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '72px', height: '72px',
              borderRadius: '10px',
              background: data.photo ? 'transparent' : C.surface,
              border: `1px solid ${C.border}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              flexShrink: 0,
            }}>
              {data.photo ? (
                <img src={data.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <ImageIcon size={24} color={C.textDim} />
              )}
            </div>
            <label style={{ ...secondaryBtn, cursor: 'pointer', margin: 0 }}>
              <Camera size={16} />
              {data.photo ? 'Cambiar foto' : 'Tomar foto'}
              <input type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} style={{ display: 'none' }} />
            </label>
          </div>
        </div>

        {/* Nombre */}
        <Field label="Nombre *" value={data.name} onChange={v => update('name', v)} placeholder="Ej: D-Glucosa anhidra" />

        {/* Categoría */}
        <div>
          <Label>Categoría *</Label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
            {Object.entries(CATEGORIES).map(([key, cat]) => {
              const Icon = cat.icon;
              const active = data.category === key;
              return (
                <button
                  key={key}
                  onClick={() => update('category', key)}
                  style={{
                    background: active ? `${cat.color}25` : C.surface,
                    border: `1px solid ${active ? cat.color : C.border}`,
                    borderRadius: '8px',
                    padding: '10px',
                    color: active ? cat.color : C.text,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: '13px',
                    fontWeight: active ? 600 : 500,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}>
                  <Icon size={16} />
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="Marca / Proveedor" value={data.brand} onChange={v => update('brand', v)} placeholder="Ej: Sigma-Aldrich" />

        <Field label="Código de barras / SKU" value={data.barcode} onChange={v => update('barcode', v)} placeholder="Ej: 7501234567890" mono />

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px' }}>
          <Field label="Cantidad" type="number" value={data.quantity} onChange={v => update('quantity', v)} placeholder="100" />
          <div>
            <Label>Unidad *</Label>
            <select value={data.unit} onChange={e => update('unit', e.target.value)} style={inputStyle}>
              {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
        </div>

        <Field label="Stock mínimo (alerta)" type="number" value={data.minStock} onChange={v => update('minStock', v)} placeholder="10 (deja vacío si no aplica)" />

        <Field label="Ubicación" value={data.location} onChange={v => update('location', v)} placeholder="Ej: Estante A3, repisa 2" />

        <Field label="Fecha de vencimiento" type="date" value={data.expiry} onChange={v => update('expiry', v)} />

        <div>
          <Label>Notas</Label>
          <textarea
            value={data.notes}
            onChange={e => update('notes', e.target.value)}
            placeholder="Cualquier información adicional..."
            rows={3}
            style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
          <button onClick={onCancel} style={{ ...ghostBtn, flex: 1 }}>Cancelar</button>
          <button onClick={() => canSave && onSave(data)} disabled={!canSave} style={{
            ...primaryBtn,
            flex: 2,
            opacity: canSave ? 1 : 0.45,
            cursor: canSave ? 'pointer' : 'not-allowed',
          }}>
            <Check size={16} /> Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

// ============== ITEM DETAIL ==============
function ItemDetailView({ item, history, onBack, onEdit, onDelete, onAddStock, onUseStock }) {
  const cat = CATEGORIES[item.category] || CATEGORIES.reactivo;
  const Icon = cat.icon;
  const [showMovement, setShowMovement] = useState(null); // 'in' | 'out'
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const qty = parseFloat(item.quantity) || 0;
  const minStock = parseFloat(item.minStock) || 0;
  const isLow = minStock > 0 && qty <= minStock;
  const isExpired = item.expiry && new Date(item.expiry) < new Date();
  const daysUntilExpiry = item.expiry ? Math.ceil((new Date(item.expiry) - new Date()) / 86400000) : null;

  const handleMovement = (type) => {
    if (!amount || parseFloat(amount) <= 0) return;
    if (type === 'in') onAddStock(item.id, amount, note);
    else onUseStock(item.id, amount, note);
    setShowMovement(null);
    setAmount('');
    setNote('');
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
        <button onClick={onBack} style={ghostBtn}>← Inventario</button>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button onClick={onEdit} style={iconBtn}><Edit3 size={18} color={C.text} /></button>
          <button onClick={onDelete} style={iconBtn}><Trash2 size={18} color={C.danger} /></button>
        </div>
      </div>

      {/* Encabezado */}
      <div style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: '14px',
        padding: '18px',
        marginBottom: '14px',
      }}>
        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
          <div style={{
            width: '72px', height: '72px',
            borderRadius: '10px',
            background: item.photo ? 'transparent' : `${cat.color}25`,
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            {item.photo ? (
              <img src={item.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <Icon size={32} color={cat.color} />
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{
              display: 'inline-block',
              padding: '2px 8px',
              background: `${cat.color}25`,
              color: cat.color,
              borderRadius: '4px',
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              marginBottom: '6px',
            }}>{cat.label}</span>
            <h3 style={{ margin: 0, fontSize: '19px', fontWeight: 700, lineHeight: 1.2 }}>{item.name}</h3>
            {item.brand && <p style={{ margin: '4px 0 0', fontSize: '13px', color: C.textDim }}>{item.brand}</p>}
          </div>
        </div>

        {/* Stock destacado */}
        <div style={{
          marginTop: '16px',
          padding: '12px 14px',
          background: C.bg,
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'baseline',
          gap: '6px',
          border: isLow ? `1px solid ${C.warn}` : `1px solid ${C.border}`,
        }}>
          <span style={{
            fontSize: '32px',
            fontWeight: 700,
            color: isLow ? C.warn : C.accent,
            fontFamily: '"JetBrains Mono", monospace',
            lineHeight: 1,
          }}>{qty}</span>
          <span style={{ fontSize: '14px', color: C.textDim, fontFamily: '"JetBrains Mono", monospace' }}>{item.unit}</span>
          {minStock > 0 && (
            <span style={{ marginLeft: 'auto', fontSize: '11px', color: isLow ? C.warn : C.textDim }}>
              {isLow ? '⚠ Bajo mínimo' : `Mín: ${minStock} ${item.unit}`}
            </span>
          )}
        </div>

        {/* Botones rápidos */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '12px' }}>
          <button onClick={() => setShowMovement('in')} style={{
            background: 'rgba(111,207,151,0.12)',
            border: `1px solid ${C.accent}`,
            color: C.accent,
            padding: '11px',
            borderRadius: '10px',
            fontFamily: 'inherit',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}>
            <ArrowUp size={16} /> Incorporar
          </button>
          <button onClick={() => setShowMovement('out')} style={{
            background: 'rgba(229,91,91,0.12)',
            border: `1px solid ${C.danger}`,
            color: C.danger,
            padding: '11px',
            borderRadius: '10px',
            fontFamily: 'inherit',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
          }}>
            <ArrowDown size={16} /> Usar
          </button>
        </div>
      </div>

      {/* Detalles */}
      <div style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: '14px',
        padding: '6px 0',
        marginBottom: '14px',
      }}>
        {item.location && <DetailRow label="Ubicación" value={item.location} />}
        {item.barcode && <DetailRow label="Código" value={item.barcode} mono />}
        {item.expiry && (
          <DetailRow
            label="Vence"
            value={`${new Date(item.expiry).toLocaleDateString('es-CL')}${daysUntilExpiry !== null ? ` (${isExpired ? 'venció hace' : 'en'} ${Math.abs(daysUntilExpiry)} día${Math.abs(daysUntilExpiry) !== 1 ? 's' : ''})` : ''}`}
            color={isExpired ? C.danger : daysUntilExpiry <= 30 ? C.warn : null}
          />
        )}
        {item.notes && <DetailRow label="Notas" value={item.notes} />}
      </div>

      {/* Historial */}
      {history.length > 0 && (
        <>
          <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: 700, color: C.textDim, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
            Historial ({history.length})
          </h3>
          <div style={{
            background: C.surface,
            border: `1px solid ${C.border}`,
            borderRadius: '10px',
            overflow: 'hidden',
          }}>
            {history.slice(0, 20).map((h, i) => (
              <div key={h.id} style={{
                padding: '10px 14px',
                borderBottom: i < Math.min(history.length, 20) - 1 ? `1px solid ${C.border}` : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}>
                <div style={{
                  width: '28px', height: '28px',
                  borderRadius: '6px',
                  background: h.type === 'out' ? 'rgba(229,91,91,0.15)' : 'rgba(111,207,151,0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  {h.type === 'out' ? <ArrowDown size={14} color={C.danger} /> : <ArrowUp size={14} color={C.accent} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: 600 }}>
                    {h.type === 'in' ? '+' : h.type === 'create' ? '★ ' : '−'}{h.amount} {h.unit}
                  </div>
                  {h.note && <div style={{ fontSize: '11px', color: C.textDim, marginTop: '1px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.note}</div>}
                </div>
                <div style={{ fontSize: '10px', color: C.textDim, fontFamily: '"JetBrains Mono", monospace', textAlign: 'right' }}>
                  {new Date(h.timestamp).toLocaleDateString('es-CL')}<br />
                  {new Date(h.timestamp).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Modal movimiento */}
      {showMovement && (
        <div style={modalBackdrop} onClick={() => setShowMovement(null)}>
          <div style={modalSheet} onClick={e => e.stopPropagation()}>
            <div style={{ width: '36px', height: '4px', background: C.border, borderRadius: '2px', margin: '0 auto 14px' }} />
            <h3 style={{ margin: '0 0 16px', fontSize: '18px', fontWeight: 700 }}>
              {showMovement === 'in' ? 'Incorporar al stock' : 'Registrar uso'}
            </h3>
            <div style={{ marginBottom: '12px' }}>
              <Label>Cantidad ({item.unit})</Label>
              <input
                type="number"
                step="any"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="0"
                autoFocus
                style={inputStyle}
              />
            </div>
            <div style={{ marginBottom: '14px' }}>
              <Label>Nota (opcional)</Label>
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={showMovement === 'in' ? 'Ej: OC-2024-15' : 'Ej: Práctica martes'}
                style={inputStyle}
              />
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setShowMovement(null)} style={{ ...ghostBtn, flex: 1 }}>Cancelar</button>
              <button onClick={() => handleMovement(showMovement)} style={{
                ...primaryBtn,
                flex: 2,
                background: showMovement === 'in' ? C.accent : C.danger,
                color: C.bg,
              }}>Confirmar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============== REPORTS ==============
function ReportsView({ items, history, stats }) {
  const exportCSV = () => {
    const headers = ['Nombre', 'Categoría', 'Marca', 'Cantidad', 'Unidad', 'Stock mínimo', 'Ubicación', 'Vence', 'Código', 'Notas'];
    const rows = items.map(i => [
      i.name, CATEGORIES[i.category]?.label || i.category,
      i.brand || '', i.quantity || 0, i.unit || '', i.minStock || '',
      i.location || '', i.expiry || '', i.barcode || '', (i.notes || '').replace(/\n/g, ' ')
    ]);
    const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventario-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const byCategory = Object.keys(CATEGORIES).map(key => ({
    key,
    ...CATEGORIES[key],
    count: items.filter(i => i.category === key).length,
  }));

  const lastWeek = Date.now() - 7 * 86400000;
  const recentMovements = history.filter(h => h.timestamp > lastWeek);
  const movementsIn = recentMovements.filter(h => h.type === 'in').length;
  const movementsOut = recentMovements.filter(h => h.type === 'out').length;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '18px' }}>
        <h2 style={{ margin: 0, fontSize: '22px', fontWeight: 700 }}>Reportes</h2>
        <button onClick={exportCSV} style={{ ...secondaryBtn, padding: '8px 14px' }}>
          <Download size={14} /> CSV
        </button>
      </div>

      <SectionHeader title="Última semana" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '18px' }}>
        <KPIBox label="Incorporaciones" value={movementsIn} color={C.accent} sub="últimos 7 días" />
        <KPIBox label="Usos" value={movementsOut} color={C.danger} sub="últimos 7 días" />
      </div>

      <SectionHeader title="Distribución por categoría" />
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: '10px', marginBottom: '18px' }}>
        {byCategory.map((c, i) => {
          const Icon = c.icon;
          const total = items.length || 1;
          const pct = (c.count / total) * 100;
          return (
            <div key={c.key} style={{
              padding: '12px 14px',
              borderBottom: i < byCategory.length - 1 ? `1px solid ${C.border}` : 'none',
              display: 'grid',
              gridTemplateColumns: 'auto 1fr auto',
              alignItems: 'center',
              gap: '12px',
            }}>
              <Icon size={18} color={c.color} />
              <div>
                <div style={{ fontSize: '13px', fontWeight: 500 }}>{c.label}</div>
                <div style={{ marginTop: '4px', height: '4px', background: C.border, borderRadius: '2px', overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: c.color, transition: 'width 0.3s' }} />
                </div>
              </div>
              <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: '13px', fontWeight: 700, color: c.color, minWidth: '32px', textAlign: 'right' }}>{c.count}</div>
            </div>
          );
        })}
      </div>

      <SectionHeader title="Estado actual" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <StatusBox label="Vencidos" count={stats.expired.length} color={C.danger} />
        <StatusBox label="Stock bajo" count={stats.lowStock.length} color={C.warn} />
        <StatusBox label="Próximos a vencer (30d)" count={stats.expiring.length} color={C.warn} />
      </div>
    </div>
  );
}

// ============== COMPONENTES COMUNES ==============
function NavBtn({ icon: Icon, label, active, onClick }) {
  return (
    <button onClick={onClick} style={{
      background: 'transparent',
      border: 'none',
      padding: '12px 6px',
      cursor: 'pointer',
      color: active ? C.accent : C.textDim,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '3px',
      fontFamily: 'inherit',
    }}>
      <Icon size={20} />
      <span style={{ fontSize: '10px', fontWeight: active ? 600 : 500 }}>{label}</span>
    </button>
  );
}

function KPIBox({ label, value, color, sub }) {
  return (
    <div style={{
      background: C.surface,
      border: `1px solid ${C.border}`,
      borderRadius: '10px',
      padding: '14px',
    }}>
      <div style={{ fontSize: '11px', color: C.textDim, fontFamily: '"JetBrains Mono", monospace', letterSpacing: '0.04em', textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: '28px', fontWeight: 700, color, marginTop: '4px', lineHeight: 1, fontFamily: '"JetBrains Mono", monospace' }}>{value}</div>
      {sub && <div style={{ fontSize: '11px', color: C.textDim, marginTop: '2px' }}>{sub}</div>}
    </div>
  );
}

function SectionHeader({ title }) {
  return (
    <h3 style={{
      margin: '0 0 10px',
      fontSize: '11px',
      fontWeight: 700,
      color: C.textDim,
      letterSpacing: '0.06em',
      textTransform: 'uppercase',
      fontFamily: '"JetBrains Mono", monospace',
    }}>{title}</h3>
  );
}

function AlertCard({ icon: Icon, color, title, subtitle, onClick }) {
  return (
    <button onClick={onClick} style={{
      background: `${color}12`,
      border: `1px solid ${color}40`,
      borderLeft: `3px solid ${color}`,
      borderRadius: '10px',
      padding: '12px 14px',
      textAlign: 'left',
      cursor: 'pointer',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      color: C.text,
      fontFamily: 'inherit',
      width: '100%',
    }}>
      <Icon size={18} color={color} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '13px', fontWeight: 600 }}>{title}</div>
        <div style={{ fontSize: '11px', color: C.textDim, marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subtitle}</div>
      </div>
      <ChevronRight size={16} color={C.textDim} />
    </button>
  );
}

function FilterChip({ label, active, onClick, count, color }) {
  return (
    <button onClick={onClick} style={{
      padding: '7px 14px',
      background: active ? (color || C.accent) : C.surface,
      color: active ? C.bg : C.text,
      border: `1px solid ${active ? (color || C.accent) : C.border}`,
      borderRadius: '20px',
      fontSize: '12px',
      fontWeight: 600,
      cursor: 'pointer',
      fontFamily: 'inherit',
      whiteSpace: 'nowrap',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      flexShrink: 0,
    }}>
      {label}
      {count !== undefined && (
        <span style={{
          fontSize: '10px',
          background: active ? 'rgba(0,0,0,0.18)' : C.border,
          padding: '1px 6px',
          borderRadius: '8px',
          fontWeight: 700,
        }}>{count}</span>
      )}
    </button>
  );
}

function DetailRow({ label, value, color, mono }) {
  return (
    <div style={{
      padding: '10px 16px',
      borderBottom: `1px solid ${C.border}`,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: '12px',
    }}>
      <span style={{ fontSize: '12px', color: C.textDim, flexShrink: 0 }}>{label}</span>
      <span style={{
        fontSize: '13px',
        color: color || C.text,
        textAlign: 'right',
        fontFamily: mono ? '"JetBrains Mono", monospace' : 'inherit',
        fontWeight: color ? 600 : 400,
      }}>{value}</span>
    </div>
  );
}

function StatusBox({ label, count, color }) {
  return (
    <div style={{
      background: C.surface,
      border: `1px solid ${C.border}`,
      borderLeft: `3px solid ${color}`,
      borderRadius: '10px',
      padding: '12px 16px',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
    }}>
      <span style={{ fontSize: '13px', fontWeight: 500 }}>{label}</span>
      <span style={{ fontSize: '18px', fontWeight: 700, color, fontFamily: '"JetBrains Mono", monospace' }}>{count}</span>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', placeholder, mono }) {
  return (
    <div>
      <Label>{label}</Label>
      <input
        type={type}
        value={value || ''}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        style={{ ...inputStyle, fontFamily: mono ? '"JetBrains Mono", monospace' : inputStyle.fontFamily }}
      />
    </div>
  );
}

function Label({ children }) {
  return (
    <div style={{
      fontSize: '11px',
      color: C.textDim,
      marginBottom: '6px',
      fontFamily: '"JetBrains Mono", monospace',
      letterSpacing: '0.04em',
      textTransform: 'uppercase',
      fontWeight: 600,
    }}>{children}</div>
  );
}

// ============== ESTILOS COMUNES ==============
const inputStyle = {
  width: '100%',
  padding: '11px 12px',
  background: C.surfaceLight,
  border: `1px solid ${C.border}`,
  borderRadius: '8px',
  color: C.text,
  fontSize: '14px',
  fontFamily: '"Inter", -apple-system, system-ui, sans-serif',
  boxSizing: 'border-box',
  outline: 'none',
};

const primaryBtn = {
  background: C.accent,
  color: C.bg,
  border: 'none',
  padding: '12px 18px',
  borderRadius: '10px',
  fontSize: '14px',
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
};

const secondaryBtn = {
  background: C.surface,
  color: C.text,
  border: `1px solid ${C.border}`,
  padding: '12px 18px',
  borderRadius: '10px',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: 'inherit',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
};

const ghostBtn = {
  background: 'transparent',
  color: C.textDim,
  border: 'none',
  padding: '10px 14px',
  borderRadius: '8px',
  fontSize: '13px',
  fontWeight: 500,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const iconBtn = {
  background: C.surface,
  border: `1px solid ${C.border}`,
  borderRadius: '8px',
  padding: '8px',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const modalBackdrop = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.6)',
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  zIndex: 200,
  padding: '0',
};

const modalSheet = {
  background: C.surface,
  borderTop: `1px solid ${C.border}`,
  borderRadius: '20px 20px 0 0',
  width: '100%',
  maxWidth: '480px',
  padding: '14px 20px 28px',
  maxHeight: '85vh',
  overflowY: 'auto',
};


// Montar la app en el DOM
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(React.createElement(App));
