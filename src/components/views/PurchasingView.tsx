import { useState } from 'react';
import { CheckSquare, ExternalLink, Plus, Square, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatCurrency } from '../../lib/operations';
import type { PurchaseChannel, PurchaseItem, PurchaseStatus } from '../../types/shop';

export function PurchasingView() {
  const { data, isAdmin, savePurchase, updatePurchaseStatus, deletePurchase } = useStore();
  const [channelTab, setChannelTab] = useState<'all' | 'online' | 'in_store'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [receiptDraft, setReceiptDraft] = useState<Record<string, string>>({});

  const [newItem, setNewItem] = useState({
    channel: 'online' as PurchaseChannel,
    productName: '',
    description: '',
    quantity: 1,
    estimatedPrice: 0,
    purchaseLink: '',
    assignedEmployeeId: '',
  });

  const onlineItems = data.purchases.filter((p) => p.channel === 'online');
  const inStoreItems = data.purchases.filter((p) => p.channel === 'in_store');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.productName.trim()) return;
    await savePurchase({
      channel: newItem.channel,
      productName: newItem.productName.trim(),
      description: newItem.description.trim(),
      quantity: Number(newItem.quantity) || 1,
      estimatedPrice: Number(newItem.estimatedPrice) || 0,
      purchaseLink: newItem.purchaseLink.trim() || undefined,
      assignedEmployeeId: newItem.assignedEmployeeId || undefined,
      status: 'pending',
    });
    setNewItem({
      channel: 'online',
      productName: '',
      description: '',
      quantity: 1,
      estimatedPrice: 0,
      purchaseLink: '',
      assignedEmployeeId: '',
    });
    setShowAdd(false);
  };

  const renderSection = (channel: PurchaseChannel, title: string, items: PurchaseItem[]) => {
    const doneCount = items.filter((i) => i.status === 'delivered' || i.status === 'purchased').length;
    const statusOptions: PurchaseStatus[] =
      channel === 'online' ? ['pending', 'ordered', 'delivered'] : ['pending', 'purchased', 'not_available'];

    return (
      <div className="bg-[#F2E9DC] text-[#261F1A] border-2 border-[#D9CEBF] overflow-hidden shadow-[6px_7px_0_rgba(0,0,0,0.24)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-dashed border-[#D9CEBF] bg-[#ECE1CE]/60">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">
              {channel === 'online' ? 'Online Procurement Slip' : 'In-Store Errand Slip'}
            </p>
            <h2 className="font-display text-lg font-bold text-[#211B16] mt-0.5">{title}</h2>
            <p className="font-mono tabular-nums text-[11px] text-[#6E5F52] mt-0.5">
              {doneCount}/{items.length} checked off
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setNewItem((prev) => ({ ...prev, channel }));
                setShowAdd(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#633F26] bg-white border border-[#D9CEBF] hover:bg-[#EAE0CE] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Item
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D9CEBF] font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26] bg-[#EAE0CE]/45">
                <th className="py-2.5 px-5 w-10">Done</th>
                <th className="py-2.5 px-3">Item &amp; Details</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Est. Cost</th>
                <th className="py-2.5 px-3">{channel === 'online' ? 'Purchase Link' : 'Assigned To'}</th>
                <th className="py-2.5 px-3">Receipt / Ref</th>
                <th className="py-2.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9CEBF]/75 text-xs">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#6E5F52]">
                    No {channel === 'online' ? 'online' : 'in-store'} items listed yet.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const checked = item.status === 'delivered' || item.status === 'purchased';
                  const assignedEmp = data.employees.find((e) => e.id === item.assignedEmployeeId);

                  return (
                    <tr key={item.id} className="hover:bg-[#ECE1CE]/50 transition-colors">
                      <td className="py-3 px-5">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          aria-label={`Check off "${item.productName}"`}
                          onClick={() =>
                            updatePurchaseStatus(
                              item.id,
                              channel === 'online'
                                ? checked ? 'pending' : 'delivered'
                                : checked ? 'pending' : 'purchased',
                              receiptDraft[item.id] ?? item.receiptRef
                            )
                          }
                          className="block"
                        >
                          {checked ? (
                            <CheckSquare className="w-5 h-5 text-[#2D3E30]" />
                          ) : (
                            <Square className="w-5 h-5 text-[#A3704C] hover:text-[#633F26]" />
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-3 min-w-[220px]">
                        <div className={`font-semibold ${checked ? 'line-through text-[#827366]' : 'text-[#211B16]'}`}>
                          {item.productName}
                        </div>
                        {item.description && (
                          <div className="text-[11px] text-[#5B4E43] mt-0.5 leading-snug">{item.description}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-[#3C332B]">
                        {item.quantity}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right font-semibold text-[#211B16]">
                        {formatCurrency(item.estimatedPrice)}
                      </td>
                      <td className="py-3 px-3">
                        {channel === 'online' ? (
                          item.purchaseLink ? (
                            <a
                              href={item.purchaseLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#633F26] hover:text-[#211B16] hover:underline whitespace-nowrap"
                            >
                              Open Link <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-[#827366]">—</span>
                          )
                        ) : (
                          <span className="user-name text-[12px] text-[#211B16]">{assignedEmp?.fullName || 'Unassigned'}</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          placeholder="Invoice / receipt #"
                          value={receiptDraft[item.id] ?? item.receiptRef ?? ''}
                          onChange={(e) => setReceiptDraft({ ...receiptDraft, [item.id]: e.target.value })}
                          onBlur={() => {
                            const val = receiptDraft[item.id];
                            if (val !== undefined && val !== item.receiptRef) {
                              updatePurchaseStatus(item.id, item.status, val.trim());
                            }
                          }}
                          className="w-60 px-2 py-1 text-[11px] font-mono tracking-normal bg-white border border-[#D9CEBF] text-[#261F1A] placeholder:text-[#827366]"
                        />
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <select
                            aria-label={`Status for ${item.productName}`}
                            value={item.status}
                            onChange={(e) =>
                              updatePurchaseStatus(
                                item.id,
                                e.target.value as PurchaseStatus,
                                receiptDraft[item.id] ?? item.receiptRef
                              )
                            }
                            className="px-2 py-1 text-xs bg-white border border-[#D9CEBF] text-[#261F1A] uppercase"
                          >
                            {statusOptions.map((st) => (
                              <option key={st} value={st}>
                                {st.replace('_', ' ')}
                              </option>
                            ))}
                          </select>
                          {isAdmin && (
                            <button
                              type="button"
                              aria-label={`Delete ${item.productName}`}
                              onClick={() => deletePurchase(item.id)}
                              className="p-1 text-[#827366] hover:text-[#991B1B]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#A3704C]">
            Supply Orders &amp; Receipt References
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F2E9DC] mt-1">
            To-Buy &amp; Purchasing Lists
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#1B211C] border border-[rgba(242,233,220,0.12)]">
            {([
              ['all', 'All'],
              ['online', 'Online'],
              ['in_store', 'In-Store'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChannelTab(key)}
                className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  channelTab === key
                    ? 'bg-[#A3704C] text-white'
                    : 'text-[#D7CABB]/75 hover:text-[#F2E9DC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#A3704C] text-white border border-[#633F26] text-xs font-semibold hover:bg-[#B47E58] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Add Purchase
            </button>
          )}
        </div>
      </div>

      <div className="space-y-5">
        {(channelTab === 'all' || channelTab === 'online') &&
          renderSection('online', 'A. Online Purchases', onlineItems)}
        {(channelTab === 'all' || channelTab === 'in_store') &&
          renderSection('in_store', 'B. In-Store Purchases', inStoreItems)}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSave} className="parchment-slip w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-dashed border-[#D9CEBF]">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#633F26]">Requisition Slip</p>
                <h2 className="font-display text-lg font-bold text-[#211B16]">Add Purchasing Item</h2>
              </div>
              <button type="button" onClick={() => setShowAdd(false)} aria-label="Close">
                <X className="w-4 h-4 text-[#633F26]" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                Category
                <select
                  value={newItem.channel}
                  onChange={(e) => setNewItem({ ...newItem, channel: e.target.value as PurchaseChannel })}
                  className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                >
                  <option value="online">A. Online Purchase</option>
                  <option value="in_store">B. In-Store Purchase</option>
                </select>
              </label>

              <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                Product Name
                <input
                  type="text"
                  required
                  value={newItem.productName}
                  onChange={(e) => setNewItem({ ...newItem, productName: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                />
              </label>

              <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                Description / Notes
                <input
                  type="text"
                  value={newItem.description}
                  onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Quantity
                  <input
                    type="number"
                    min={1}
                    required
                    value={newItem.quantity}
                    onChange={(e) => setNewItem({ ...newItem, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] text-sm font-mono font-normal"
                  />
                </label>
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Est. Price / Budget (PHP)
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={newItem.estimatedPrice}
                    onChange={(e) => setNewItem({ ...newItem, estimatedPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] text-sm font-mono font-normal"
                  />
                </label>
              </div>

              {newItem.channel === 'online' ? (
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Purchase Link
                  <input
                    type="url"
                    placeholder="https://..."
                    value={newItem.purchaseLink}
                    onChange={(e) => setNewItem({ ...newItem, purchaseLink: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                  />
                </label>
              ) : (
                <label className="block space-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#633F26]">
                  Assigned Employee
                  <select
                    value={newItem.assignedEmployeeId}
                    onChange={(e) => setNewItem({ ...newItem, assignedEmployeeId: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-[#D9CEBF] text-[#261F1A] font-sans text-sm font-normal tracking-normal uppercase"
                  >
                    <option value="">Unassigned</option>
                    {data.employees.filter((e) => e.active).map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.fullName}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 px-6 py-4 border-t border-dashed border-[#D9CEBF] bg-[#ECE1CE]/60">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-xs font-semibold border border-[#D9CEBF] bg-white text-[#633F26] hover:bg-[#EAE0CE]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-[#F9F6F0] bg-[#2D3E30] border border-[#1A261C] hover:bg-[#233226]"
              >
                Save Item
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
