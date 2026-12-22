import React, { useRef, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { DecimalNumberInput } from '../components/ui/DecimalInput';
import { sanitizeIntegerDraft } from '../utils/budgetAmount';
import { WarningBox } from '../components/ui/WarningBox';
import { Download, Upload, ShieldAlert, CheckCircle2, Plus, Trash2, Edit2, X, Save, Cloud, MessageCircle, ExternalLink } from 'lucide-react';
import { validateAppState } from '../utils/migration';
import type { NonTermInterestRatePeriod, IncomeCategory } from '../types/finance';
import { Clock, History, Settings as SettingsIcon } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { computeDataGrowthMetrics } from '../utils/dataGrowthMonitor';
import { createDataSummary, formatSummaryLines } from '../utils/dataSummary';
import type { DataSummary } from '../utils/dataSummary';
import { addBackupHistoryEntry, getBackupHistory, clearBackupHistory, getActionLabel } from '../utils/backupHistory';
import type { BackupHistoryEntry } from '../utils/backupHistory';
import { exportProjectionCsv, exportSavingsAndDebtsCsv, printFinancialReport } from '../utils/exportReports';
import { PwaInstallButton } from '../components/ui/PwaInstallButton';
import { CloudSnapshotVault } from '../components/settings/CloudSnapshotVault';
import { normalizeMessengerUrl } from '../utils/messengerShare';

const CoupleMessengerSettings: React.FC = () => {
  const { state, updateProfile, pushSystemLog } = useAppContext();
  const [husbandName, setHusbandName] = useState(state.profile.husbandName || 'Chồng');
  const [wifeName, setWifeName] = useState(state.profile.wifeName || 'Vợ');
  const [husbandMessenger, setHusbandMessenger] = useState(state.profile.husbandMessenger || '');
  const [wifeMessenger, setWifeMessenger] = useState(state.profile.wifeMessenger || '');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveCoupleProfile = () => {
    updateProfile({
      ...state.profile,
      husbandName: husbandName.trim() || state.profile.husbandName,
      wifeName: wifeName.trim() || state.profile.wifeName,
      husbandMessenger: husbandMessenger.trim() || undefined,
      wifeMessenger: wifeMessenger.trim() || undefined,
    });
    if (pushSystemLog) {
      pushSystemLog('CẬP NHẬT', 'Hồ sơ', 'Đã cập nhật thông tin & link Messenger vợ chồng');
    }
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-blue-600" />
            <span>Hồ Sơ Tổ Ấm &amp; Kết Nối Facebook Messenger</span>
            <HelpTooltip text="Điền username hoặc link m.me của Chồng và Vợ để nút 'Chụp & Gửi Messenger' trên máy tính mở thẳng đúng khung chat của người nhận." />
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            <Cloud className="w-3.5 h-3.5 text-emerald-600" /> Đồng bộ Cloud hai vợ chồng
          </span>
        </CardTitle>
        <CardDescription>
          Nhập username Facebook (VD: <code>lhoaiphuoc</code>) hoặc dán link <code>https://m.me/...</code> của hai vợ chồng để gửi ảnh chụp nhanh báo cáo chỉ bằng 1 chạm.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-indigo-50/45 border border-indigo-200/70 space-y-3">
            <Input
              label="Tên Chồng"
              type="text"
              value={husbandName}
              onChange={(e) => setHusbandName(e.target.value)}
              placeholder="VD: Hoài Phước"
            />
            <Input
              label="Username / Link Messenger của Chồng"
              type="text"
              value={husbandMessenger}
              onChange={(e) => setHusbandMessenger(e.target.value)}
              placeholder="VD: lhoaiphuoc hoặc m.me/lhoaiphuoc"
            />
            {husbandMessenger.trim() && (
              <div className="text-[11px] text-indigo-800 flex items-center gap-1.5">
                <span className="font-semibold">Đích mở chat:</span>
                <a
                  href={normalizeMessengerUrl(husbandMessenger)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 underline truncate"
                >
                  {normalizeMessengerUrl(husbandMessenger)}
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-rose-50/45 border border-rose-200/70 space-y-3">
            <Input
              label="Tên Vợ"
              type="text"
              value={wifeName}
              onChange={(e) => setWifeName(e.target.value)}
              placeholder="VD: Diệu Hồng"
            />
            <Input
              label="Username / Link Messenger của Vợ"
              type="text"
              value={wifeMessenger}
              onChange={(e) => setWifeMessenger(e.target.value)}
              placeholder="VD: dieuhong hoặc m.me/dieuhong"
            />
            {wifeMessenger.trim() && (
              <div className="text-[11px] text-rose-900 flex items-center gap-1.5">
                <span className="font-semibold">Đích mở chat:</span>
                <a
                  href={normalizeMessengerUrl(wifeMessenger)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-blue-700 underline truncate"
                >
                  {normalizeMessengerUrl(wifeMessenger)}
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          {savedNotice && (
            <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> Đã lưu kết nối Messenger!
            </span>
          )}
          <Button type="button" onClick={handleSaveCoupleProfile} className="gap-1.5 text-xs">
            <Save className="w-3.5 h-3.5" /> Lưu Hồ sơ &amp; Kết nối Messenger
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

const IncomeCategoriesSettings: React.FC = () => {
  const { state, addIncomeCategory, updateIncomeCategory, deleteIncomeCategory } = useAppContext();
  const categories = state.incomeCategories || [];

  const [newCat, setNewCat] = useState<Omit<IncomeCategory, 'id'>>({
    name: '',
    type: 'active',
  });

  const handleAdd = () => {
    if (!newCat.name) return;
    addIncomeCategory(newCat);
    setNewCat({ name: '', type: 'active' });
  };

  const handleToggleType = (cat: IncomeCategory) => {
    updateIncomeCategory({
      ...cat,
      type: cat.type === 'active' ? 'passive' : 'active',
    });
  };

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingCat, setEditingCat] = useState<IncomeCategory | null>(null);

  const handleEditClick = (cat: IncomeCategory) => {
    setEditingId(cat.id);
    setEditingCat(cat);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingCat(null);
  };

  const handleSaveEdit = () => {
    if (editingCat && editingCat.name) {
      updateIncomeCategory(editingCat);
      setEditingId(null);
      setEditingCat(null);
    }
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Bạn có chắc chắn muốn xóa danh mục này? Các mốc thu nhập đang sử dụng danh mục này sẽ tự động chuyển thành "Thu nhập không cố định".')) {
      deleteIncomeCategory(id);
    }
  };

  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span>Cấu hình Danh mục Thu nhập</span>
            <HelpTooltip text="Quản lý các nguồn thu nhập chủ động và thụ động. Danh mục này được tự động đồng bộ thời gian thực giữa hai vợ chồng trên Firebase Cloud." />
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            <Cloud className="w-3.5 h-3.5 text-emerald-600" /> Đồng bộ Cloud hai vợ chồng
          </span>
        </CardTitle>
        <CardDescription>Quản lý các loại thu nhập và phân loại Chủ động/Thụ động để phục vụ Bức tranh Tài chính.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="bg-family-bgDark/20 p-4 rounded-xl border border-family-accent/10">
          <h4 className="font-semibold text-sm mb-3">Thêm loại thu nhập mới</h4>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-64">
              <Input label="Tên danh mục" type="text" value={newCat.name} placeholder="VD: Thuê nhà, Cổ tức..." onChange={e => { setNewCat({...newCat, name: e.target.value}); }} />
            </div>
            <div className="w-48">
              <label className="block text-xs font-semibold text-family-textMuted uppercase mb-1.5">Loại (Chủ động/Thụ động)</label>
              <select 
                className="w-full bg-white border border-stone-200/90 hover:border-family-accent/35 rounded-xl px-4 py-2.5 text-family-text focus:outline-none focus:border-family-accent focus:ring-4 focus:ring-family-accent/10 shadow-2xs transition text-xs h-[42px] cursor-pointer"
                value={newCat.type}
                onChange={(e) => { setNewCat({...newCat, type: e.target.value as 'active' | 'passive'}); }}
              >
                <option value="active">Chủ động (Active)</option>
                <option value="passive">Thụ động (Passive)</option>
              </select>
            </div>
            <Button onClick={handleAdd} size="sm" className="h-[42px] mb-[2px] gap-1"><Plus className="w-4 h-4"/> Thêm</Button>
          </div>
        </div>

        {categories.length > 0 ? (
          <table className="w-full text-left text-sm mt-4 border-collapse">
            <thead>
              <tr className="border-b border-family-accent/10 text-family-textMuted text-xs uppercase">
                <th className="py-2 font-semibold">Tên danh mục</th>
                <th className="py-2 font-semibold">Phân loại</th>
                <th className="py-2 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat, idx) => (
                <tr key={idx} className="border-b border-family-accent/5 hover:bg-family-bgDark/10">
                  <td className="py-3 font-medium">
                    {editingId === cat.id && editingCat ? (
                      <input 
                        type="text" 
                        value={editingCat.name} 
                        onChange={(e) => { setEditingCat({...editingCat, name: e.target.value}); }}
                        className="w-full bg-family-bg border border-family-accent/30 rounded px-2 py-1 text-xs outline-none"
                      />
                    ) : (
                      <>
                        {cat.name}
                        {cat.isDefault && <span className="ml-2 text-[10px] bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded">Mặc định</span>}
                      </>
                    )}
                  </td>
                  <td className="py-3">
                    {editingId === cat.id && editingCat ? (
                      <select 
                        value={editingCat.type}
                        onChange={(e) => { setEditingCat({...editingCat, type: e.target.value as 'active' | 'passive'}); }}
                        className="bg-family-bg border border-family-accent/30 rounded px-2 py-1 text-xs outline-none"
                      >
                        <option value="active">Chủ động</option>
                        <option value="passive">Thụ động</option>
                      </select>
                    ) : (
                      <button onClick={() => { handleToggleType(cat); }} className={`text-xs px-2 py-1 rounded font-bold cursor-pointer hover:opacity-80 ${cat.type === 'passive' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                        {cat.type === 'passive' ? 'Thụ động' : 'Chủ động'}
                      </button>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex justify-end gap-1">
                      {editingId === cat.id ? (
                          <>
                            <Button variant="outline" size="sm" onClick={handleSaveEdit} className="text-green-600 hover:text-green-800 hover:bg-green-50 px-2 h-8">
                              <Save className="w-4 h-4" />
                            </Button>
                            <Button variant="outline" size="sm" onClick={handleCancelEdit} className="text-gray-500 hover:text-gray-700 hover:bg-gray-50 px-2 h-8">
                              <X className="w-4 h-4" />
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button variant="outline" size="sm" onClick={() => { handleEditClick(cat); }} className="text-blue-500 hover:text-blue-700 hover:bg-blue-50 px-2 h-8">
                              <Edit2 className="w-4 h-4" />
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => { handleDelete(cat.id); }} className="text-red-500 hover:text-red-700 hover:bg-red-50 px-2 h-8">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-family-textMuted italic pt-2">Chưa có danh mục thu nhập nào.</p>
        )}
      </CardContent>
    </Card>
  );
};

const AssumptionsSettings: React.FC = () => {
  const { state, updateAssumptions } = useAppContext();
  const schedule = state.assumptions.nonTermInterestRateSchedule || [];
  
  const [newPeriod, setNewPeriod] = useState<NonTermInterestRatePeriod>({
    startMonth: 1,
    startYear: 2024,
    rateAnnual: 0.1,
  });
  
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingPeriod, setEditingPeriod] = useState<NonTermInterestRatePeriod | null>(null);

  const handleAdd = () => {
    updateAssumptions({
      ...state.assumptions,
      nonTermInterestRateSchedule: [...schedule, newPeriod].sort((a, b) => 
        (a.startYear * 12 + a.startMonth) - (b.startYear * 12 + b.startMonth)
      ),
    });
    setNewPeriod({ startMonth: 1, startYear: 2024, rateAnnual: 0.1 });
  };

  const handleRemove = (index: number) => {
    const updated = [...schedule];
    updated.splice(index, 1);
    updateAssumptions({
      ...state.assumptions,
      nonTermInterestRateSchedule: updated,
    });
  };

  const handleSaveEdit = () => {
    if (editingIndex !== null && editingPeriod) {
      const updated = [...schedule];
      updated[editingIndex] = editingPeriod;
      updateAssumptions({
        ...state.assumptions,
        nonTermInterestRateSchedule: updated.sort((a, b) => 
          (a.startYear * 12 + a.startMonth) - (b.startYear * 12 + b.startMonth)
        ),
      });
      setEditingIndex(null);
      setEditingPeriod(null);
    }
  };

  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span>Cấu hình Tham số Dòng tiền (Assumptions)</span>
            <HelpTooltip text="Các tham số lãi suất không kỳ hạn và giả định tài chính. Mọi điều chỉnh đều được tự động đồng bộ thời gian thực giữa hai vợ chồng trên Firebase Cloud." />
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            <Cloud className="w-3.5 h-3.5 text-emerald-600" /> Đồng bộ Cloud hai vợ chồng
          </span>
        </CardTitle>
        <CardDescription>Cấu hình Lịch sử Lãi suất không kỳ hạn để hệ thống tự động tính toán số tiền lãi khi rút gốc từng phần hoặc tất toán trước hạn.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="bg-family-bgDark/20 p-4 rounded-xl border border-family-accent/10">
          <h4 className="font-semibold text-sm mb-3">Thêm mốc Lãi suất không kỳ hạn</h4>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-24">
              <Input label="Tháng" type="number" min={1} max={12} value={newPeriod.startMonth} onChange={e => { setNewPeriod({...newPeriod, startMonth: Number(e.target.value)}); }} />
            </div>
            <div className="w-28">
              <Input label="Năm" type="number" min={2000} max={2060} value={newPeriod.startYear} onChange={e => { setNewPeriod({...newPeriod, startYear: Number(e.target.value)}); }} />
            </div>
            <div className="w-32">
              <Input label="Lãi suất (%/năm)" type="number" step="0.1" value={newPeriod.rateAnnual || ''} placeholder="VD: 0.1" onChange={e => { setNewPeriod({...newPeriod, rateAnnual: Number(e.target.value)}); }} />
            </div>
            <Button onClick={handleAdd} size="sm" className="h-10 mb-[2px] gap-1"><Plus className="w-4 h-4"/> Thêm</Button>
          </div>
        </div>

        {schedule.length > 0 ? (
          <table className="w-full text-left text-sm mt-4 border-collapse">
            <thead>
              <tr className="border-b border-family-accent/10 text-family-textMuted text-xs uppercase">
                <th className="py-2 font-semibold">Thời điểm áp dụng</th>
                <th className="py-2 font-semibold">Lãi suất (%/năm)</th>
                <th className="py-2 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {schedule.map((p, idx) => (
                <tr key={idx} className="border-b border-family-accent/5 hover:bg-family-bgDark/10">
                  <td className="py-3">
                    {editingIndex === idx && editingPeriod ? (
                       <div className="flex gap-2">
                         <input type="text" inputMode="numeric" value={editingPeriod.startMonth || ''} onChange={e => { const clean = sanitizeIntegerDraft(e.target.value, false); setEditingPeriod({...editingPeriod, startMonth: clean === '' ? 0 : Number(clean)}); }} className="w-16 bg-family-bg border border-family-accent/30 rounded px-2 py-1 text-xs outline-none" />
                         <span>/</span>
                         <input type="text" inputMode="numeric" value={editingPeriod.startYear || ''} onChange={e => { const clean = sanitizeIntegerDraft(e.target.value, false); setEditingPeriod({...editingPeriod, startYear: clean === '' ? 0 : Number(clean)}); }} className="w-20 bg-family-bg border border-family-accent/30 rounded px-2 py-1 text-xs outline-none" />
                       </div>
                    ) : (
                      `Từ Tháng ${p.startMonth}/${p.startYear}`
                    )}
                  </td>
                  <td className="py-3 text-emerald-500 font-semibold">
                    {editingIndex === idx && editingPeriod ? (
                       <DecimalNumberInput value={editingPeriod.rateAnnual} onValueChange={val => { setEditingPeriod({...editingPeriod, rateAnnual: val}); }} className="w-20 bg-family-bg border border-family-accent/30 rounded px-2 py-1 text-xs outline-none text-emerald-500" />
                    ) : (
                      `${p.rateAnnual}%`
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex justify-end gap-1">
                      {editingIndex === idx ? (
                        <>
                          <Button variant="outline" size="sm" onClick={handleSaveEdit} className="text-green-600 hover:text-green-800 hover:bg-green-50 px-2 h-8">
                            <Save className="w-4 h-4" />
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => { setEditingIndex(null); }} className="text-gray-500 hover:text-gray-700 hover:bg-gray-50 px-2 h-8">
                            <X className="w-4 h-4" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button variant="outline" size="sm" onClick={() => { setEditingIndex(idx); setEditingPeriod(p); }} className="text-blue-500 hover:text-blue-700 hover:bg-blue-50 px-2 h-8">
                            <Edit2 className="w-4 h-4" />
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => { handleRemove(idx); }} className="text-red-500 hover:text-red-700 hover:bg-red-50 px-2 h-8">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-family-textMuted italic pt-2">Chưa có cấu hình lãi suất. Hệ thống sẽ mặc định lãi suất 0% cho phần rút trước hạn nếu không có dữ liệu.</p>
        )}
      </CardContent>
    </Card>
  );
};

const AssetAllocationSettings: React.FC = () => {
  const { state, updateAssets } = useAppContext();
  const [localAssets, setLocalAssets] = useState(state.assets);
  const [isEditing, setIsEditing] = useState(false);

  React.useEffect(() => {
    if (!isEditing) {
      setLocalAssets(state.assets);
    }
  }, [state.assets, isEditing]);

  const totalAllocation = localAssets.reduce((sum, a) => sum + (a.targetAllocationPercent || 0), 0);
  const isValid = Math.abs(totalAllocation - 100) < 0.01;

  const handleSave = () => {
    if (!isValid) {
      alert('Tổng tỷ trọng mục tiêu phải đúng bằng 100%');
      return;
    }
    updateAssets(localAssets);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setLocalAssets(state.assets);
    setIsEditing(false);
  };

  return (
    <Card className="lg:col-span-3">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span>Cấu hình Tỷ trọng Mục tiêu (Asset Allocation Target)</span>
            <HelpTooltip text="Thiết lập cấu trúc danh mục đầu tư kỳ vọng (%). Mọi thay đổi tỷ trọng tại đây đều được tự động đồng bộ thời gian thực giữa hai vợ chồng trên Firebase Cloud và lưu trong toàn bộ các bản sao lưu Snapshot." />
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            <Cloud className="w-3.5 h-3.5 text-emerald-600" /> Đồng bộ Cloud hai vợ chồng
          </span>
        </CardTitle>
        <CardDescription>
          Thiết lập cấu trúc danh mục đầu tư kỳ vọng (%). Biểu đồ Radar trên màn hình Danh mục Đầu tư sẽ lấy số liệu này làm tham chiếu.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-family-accent/10 text-family-textMuted text-xs uppercase">
              <th className="py-2 font-semibold">Lớp tài sản</th>
              <th className="py-2 font-semibold">Ghi chú</th>
              <th className="py-2 font-semibold text-right">Tỷ trọng (%)</th>
            </tr>
          </thead>
          <tbody>
            {localAssets.map((asset, idx) => (
              <tr key={asset.id} className="border-b border-family-accent/5 hover:bg-family-bgDark/10">
                <td className="py-3 font-medium text-family-text">{asset.name}</td>
                <td className="py-3 text-xs text-family-textMuted max-w-xs">{asset.notes}</td>
                <td className="py-3 text-right">
                  {isEditing ? (
                    <DecimalNumberInput
                      value={asset.targetAllocationPercent}
                      onValueChange={val => {
                        const newAssets = [...localAssets];
                        newAssets[idx] = { ...newAssets[idx], targetAllocationPercent: val };
                        setLocalAssets(newAssets);
                      }}
                      className="w-20 text-right bg-family-bg border border-family-accent/30 rounded px-2 py-1 text-sm outline-none font-bold text-sky-700"
                    />
                  ) : (
                    <span className="font-bold text-sky-700">{asset.targetAllocationPercent}%</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2} className="py-3 font-bold text-right text-family-textMuted">Tổng cộng:</td>
              <td className={`py-3 font-bold text-right ${isValid ? 'text-green-600' : 'text-red-600'}`}>
                {totalAllocation}%
              </td>
            </tr>
          </tfoot>
        </table>

        <div className="flex justify-end gap-2 pt-2">
          {isEditing ? (
            <>
              <Button variant="outline" onClick={handleCancel}>Hủy</Button>
              <Button onClick={handleSave} disabled={!isValid}>Lưu cấu hình</Button>
            </>
          ) : (
            <Button onClick={() => { setIsEditing(true); }}>Chỉnh sửa tỷ trọng</Button>
          )}
        </div>
        {!isValid && isEditing && (
          <p className="text-xs text-red-500 text-right">Tổng tỷ trọng hiện tại là {totalAllocation}%. Vui lòng điều chỉnh để tổng bằng đúng 100%.</p>
        )}
      </CardContent>
    </Card>
  );
};

export const Settings: React.FC = () => {
  const { state, lastSaved, schemaVersion, importState, resetToDefault, resetBudgetToDefault, resetIncomeToDefault, resetPortfolioToDefault, resetAssumptionsToDefault, pushSystemLog } = useAppContext();

  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Enhanced backup state
  const [lastExportSummary, setLastExportSummary] = useState<{ filename: string; summary: DataSummary } | null>(null);
  const [lastImportSummary, setLastImportSummary] = useState<{ filename: string; summary: DataSummary } | null>(null);
  const [backupHistory, setBackupHistory] = useState<BackupHistoryEntry[]>(() => getBackupHistory());
  const [showHistory, setShowHistory] = useState(false);

  const handleExport = () => {
    try {
      const backup = {
        schemaVersion,
        updatedAt: new Date().toISOString(),
        data: state,
      };
      
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
      const downloadAnchor = document.createElement('a');
      
      const dateStr = new Date().toISOString().slice(0, 10);
      const filename = `finance_family_os_backup_${dateStr}.json`;
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', filename);
      document.body.appendChild(downloadAnchor);
      
      downloadAnchor.click();
      downloadAnchor.remove();

      const summary = createDataSummary(state);
      setLastExportSummary({ filename, summary });
      setLastImportSummary(null);
      addBackupHistoryEntry({ action: 'export', status: 'success', summary, filename });
      setBackupHistory(getBackupHistory());
      
      setSuccessMsg('Xuất bản tệp sao lưu JSON thành công!');
      setErrorMsg(null);
    } catch (err: any) {
      addBackupHistoryEntry({ action: 'export', status: 'error', errorMessage: err.message });
      setBackupHistory(getBackupHistory());
      setErrorMsg(`Lỗi xuất tệp: ${err.message}`);
      setSuccessMsg(null);
    }
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const importFilename = file.name;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        
        const validation = validateAppState(parsed.data || parsed);
        if (!validation.success) {
          addBackupHistoryEntry({ action: 'import', status: 'error', filename: importFilename, errorMessage: validation.error });
          setBackupHistory(getBackupHistory());
          setErrorMsg(validation.error || 'Dữ liệu JSON không đúng cấu trúc (Zod validation failed).');
          setSuccessMsg(null);
          return;
        }

        const result = importState(parsed);
        if (result.success) {
          const summary = createDataSummary(state);
          setLastImportSummary({ filename: importFilename, summary });
          setLastExportSummary(null);
          addBackupHistoryEntry({ action: 'import', status: 'success', summary, filename: importFilename });
          setBackupHistory(getBackupHistory());
          setSuccessMsg('Nhập khẩu dữ liệu thành công!');
          setErrorMsg(null);
        } else {
          addBackupHistoryEntry({ action: 'import', status: 'error', filename: importFilename, errorMessage: result.error });
          setBackupHistory(getBackupHistory());
          setErrorMsg(result.error || 'Dữ liệu JSON không đúng cấu trúc.');
          setSuccessMsg(null);
        }
      } catch (err: any) {
        addBackupHistoryEntry({ action: 'import', status: 'error', filename: importFilename, errorMessage: err.message });
        setBackupHistory(getBackupHistory());
        setErrorMsg(`Lỗi cú pháp tệp JSON: ${err.message}`);
        setSuccessMsg(null);
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleResetAll = () => {
    if (window.confirm('Lưu ý nhỏ: Bạn có chắc chắn muốn làm lại từ đầu không? Toàn bộ dữ liệu ngân sách, thu nhập và tài sản sẽ được thiết lập lại. Hãy chắc chắn bạn đã tải file dự phòng nhé!')) {
      resetToDefault();
      if (pushSystemLog) pushSystemLog('XÓA', 'Hệ thống', 'Đã đặt lại toàn bộ hệ thống về trạng thái ban đầu');
      addBackupHistoryEntry({ action: 'reset', status: 'success' });
      setBackupHistory(getBackupHistory());
      setLastExportSummary(null);
      setLastImportSummary(null);
      setSuccessMsg('Hệ thống đã được khôi phục về trạng thái trống ban đầu.');
      setErrorMsg(null);
    }
  };

  const handleResetBudget = () => {
    if (window.confirm('Bạn có chắc chắn muốn xóa sạch Lịch sử Kế hoạch Ngân sách?')) {
      resetBudgetToDefault();
      if (pushSystemLog) pushSystemLog('XÓA', 'Phân bổ', 'Đã xóa toàn bộ Kế hoạch Ngân sách');
      setSuccessMsg('Dữ liệu Ngân sách đã được làm sạch.');
      setErrorMsg(null);
    }
  };

  const handleResetIncome = () => {
    if (window.confirm('Bạn có chắc chắn muốn xóa sạch Lịch sử Kế hoạch Thu nhập?')) {
      resetIncomeToDefault();
      if (pushSystemLog) pushSystemLog('XÓA', 'Thu nhập', 'Đã xóa toàn bộ Lịch sử Thu nhập');
      setSuccessMsg('Dữ liệu Thu nhập đã được làm sạch.');
      setErrorMsg(null);
    }
  };

  const handleResetAssumptions = () => {
    if (window.confirm('Bạn có chắc chắn muốn khôi phục các chỉ số giả định (Lạm phát, Lãi suất...) về mức mặc định không?')) {
      resetAssumptionsToDefault();
      if (pushSystemLog) pushSystemLog('CẬP NHẬT', 'Giả định', 'Đã khôi phục các thông số vĩ mô về mặc định');
      setSuccessMsg('Thông số giả định đã được khôi phục.');
      setErrorMsg(null);
    }
  };

  const handleResetPortfolio = () => {
    if (window.confirm('Bạn có chắc chắn muốn làm mới toàn bộ danh mục tài sản, khoản đầu tư và số dư các quỹ không?')) {
      resetPortfolioToDefault();
      if (pushSystemLog) pushSystemLog('XÓA', 'Tài sản', 'Đã làm mới toàn bộ danh mục tài sản và đầu tư');
      setSuccessMsg('Dữ liệu Tài sản và Đầu tư đã được làm sạch.');
      setErrorMsg(null);
    }
  };

  const handleClearBackupHistory = () => {
    if (window.confirm('Xóa toàn bộ lịch sử sao lưu?')) {
      clearBackupHistory();
      setBackupHistory([]);
    }
  };

  // Format timestamp nicely
  const formatSavedTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleString('vi-VN');
    } catch (_) {
      return isoString;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <PageHeader
          icon={<SettingsIcon className="w-5 h-5 text-stone-600" />}
          title="Cài đặt & Đồng bộ"
          helpText="Cấu hình tỷ trọng tài sản mục tiêu, danh mục thu nhập, giả định vĩ mô, đồng bộ 100% Cloud Firestore và sao lưu an toàn."
          subtitle="Quản lý cài đặt ứng dụng PWA, đồng bộ Cloud, sao lưu dữ liệu và kiểm soát phiên bản của Hệ điều hành tài chính gia đình."
        />
        <p className="text-sm text-family-textMuted mt-1">

        </p>
      </div>

      {successMsg && <WarningBox type="info" message={successMsg} className="bg-green-50/50 border-green-200 text-green-800" />}
      {errorMsg && <WarningBox type="danger" message={errorMsg} />}

      <PwaInstallButton variant="card" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <CoupleMessengerSettings />
        <AssetAllocationSettings />
        <IncomeCategoriesSettings />
        <AssumptionsSettings />
        {/* Backup & Restore */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Bảo mật & Sao lưu dữ liệu
              <HelpTooltip text="Xuất/nhập tệp JSON để sao lưu hoặc di chuyển dữ liệu giữa các thiết bị. Hệ thống cũng hỗ trợ sao lưu tự động định kỳ." />
            </CardTitle>
            <CardDescription>
              Xuất tệp dự phòng JSON để lưu trữ ngoại tuyến hoặc khôi phục dữ liệu từ tệp sao lưu cũ.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Export/Import feedback banners */}
            {lastExportSummary && (
              <div className="p-4 bg-emerald-50/80 border border-emerald-200 rounded-2xl space-y-2">
                <h4 className="font-bold text-sm text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Xuất dữ liệu thành công!
                </h4>
                <p className="text-[11px] text-emerald-700 font-medium">📁 File: {lastExportSummary.filename}</p>
                <div className="text-[11px] text-emerald-600 space-y-0.5">
                  {formatSummaryLines(lastExportSummary.summary).map((line, i) => (
                    <p key={i}>• {line}</p>
                  ))}
                </div>
              </div>
            )}
            {lastImportSummary && (
              <div className="p-4 bg-blue-50/80 border border-blue-200 rounded-2xl space-y-2">
                <h4 className="font-bold text-sm text-blue-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Nhập dữ liệu thành công!
                </h4>
                <p className="text-[11px] text-blue-700 font-medium">📁 File: {lastImportSummary.filename}</p>
                <div className="text-[11px] text-blue-600 space-y-0.5">
                  {formatSummaryLines(lastImportSummary.summary).map((line, i) => (
                    <p key={i}>• {line}</p>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Export action */}
              <div className="p-4 border border-family-accent/10 rounded-2xl bg-family-bgDark/20 flex flex-col justify-between h-40">
                <div>
                  <h4 className="font-bold text-xs text-family-text flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-family-accent" /> Xuất dữ liệu (Export)
                  </h4>
                  <p className="text-[11px] text-family-textMuted mt-1.5 leading-relaxed">
                    Tải về toàn bộ cấu hình, lịch trình thu nhập, danh mục tài sản và các kịch bản đang chạy của hai vợ chồng dưới dạng tệp JSON.
                  </p>
                </div>
                <div className="space-y-1.5 mt-2">
                  <Button onClick={handleExport} className="w-full text-xs">Tải xuống tệp sao lưu (.json)</Button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => exportProjectionCsv(state.resolvedMonthlyDb || [])}
                      className="px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-family-accent/20 bg-white hover:bg-family-accent/5 text-family-text transition cursor-pointer"
                    >
                      📊 Xuất RDPD (.csv)
                    </button>
                    <button
                      type="button"
                      onClick={() => exportSavingsAndDebtsCsv(state)}
                      className="px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-family-accent/20 bg-white hover:bg-family-accent/5 text-family-text transition cursor-pointer"
                    >
                      🏦 Sổ TK & Nợ (.csv)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={printFinancialReport}
                    className="w-full px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition cursor-pointer flex items-center justify-center gap-1"
                  >
                    🖨️ In / Lưu Báo cáo (PDF)
                  </button>
                </div>
              </div>

              {/* Import action */}
              <div className="p-4 border border-family-accent/10 rounded-2xl bg-family-bgDark/20 flex flex-col justify-between h-40">
                <div>
                  <h4 className="font-bold text-xs text-family-text flex items-center gap-1.5">
                    <Upload className="w-4 h-4 text-family-accent" /> Nhập dữ liệu (Import)
                  </h4>
                  <p className="text-[11px] text-family-textMuted mt-1.5 leading-relaxed">
                    Khôi phục dữ liệu từ tệp sao lưu JSON đã tải về trước đó. Hệ thống sẽ tự động đối soát phiên bản và cấu trúc dữ liệu.
                  </p>
                </div>
                <div>
                  <input
                    type="file"
                    accept=".json"
                    ref={fileInputRef}
                    onChange={handleImport}
                    className="hidden"
                  />
                  <Button
                    onClick={() => fileInputRef.current?.click()}
                    variant="secondary"
                    className="w-full text-xs"
                  >
                    Tải lên tệp sao lưu
                  </Button>
                </div>
              </div>
            </div>

            {/* Cloud Snapshot Vault Section */}
            <CloudSnapshotVault onRestoreSuccess={() => setSuccessMsg('Đã khôi phục dữ liệu từ Cloud Snapshot thành công!')} />


            {/* Backup History */}
            <div className="border-t border-family-accent/10 pt-6">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-bold text-xs text-family-text flex items-center gap-1.5">
                  <History className="w-4 h-4 text-family-accent" /> Lịch sử thao tác
                  <HelpTooltip text="Ghi lại các lần xuất, nhập, xóa dữ liệu và sao lưu tự động gần nhất." />
                </h4>
                <div className="flex items-center gap-2">
                  {backupHistory.length > 0 && (
                    <button
                      onClick={handleClearBackupHistory}
                      className="text-[10px] text-red-400 hover:text-red-600 transition-colors"
                    >
                      Xóa lịch sử
                    </button>
                  )}
                  <button
                    onClick={() => { setShowHistory(!showHistory); }}
                    className="text-[10px] text-family-accent hover:text-family-text transition-colors font-semibold"
                  >
                    {showHistory ? 'Ẩn' : `Hiện (${backupHistory.length})`}
                  </button>
                </div>
              </div>
              {showHistory && (
                backupHistory.length > 0 ? (
                  <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                    {backupHistory.slice(0, 20).map((entry) => (
                      <div key={entry.id} className="flex items-center gap-3 p-2.5 bg-family-bgDark/15 rounded-lg text-[11px]">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${entry.status === 'success' ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        <span className="text-family-textMuted w-32 shrink-0">
                          {formatSavedTime(entry.timestamp)}
                        </span>
                        <span className="font-semibold text-family-text w-28 shrink-0">
                          {getActionLabel(entry.action)}
                        </span>
                        <span className="text-family-textMuted truncate">
                          {entry.status === 'error'
                            ? `❌ ${entry.errorMessage || 'Lỗi'}`
                            : entry.filename
                              ? `📁 ${entry.filename}`
                              : entry.summary
                                ? `${entry.summary.incomeScheduleCount} mốc TN · ${entry.summary.budgetScheduleCount} mốc NS · ${entry.summary.assetsCount} tài sản`
                                : '✅ Thành công'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-family-textMuted italic">Chưa có lịch sử thao tác nào.</p>
                )
              )}
            </div>

            {/* Danger Zone: Reset Scopes */}
            <div className="border-t border-red-100 pt-6">
              <h4 className="font-bold text-xs text-red-700 flex items-center gap-1.5 mb-2">
                <ShieldAlert className="w-4 h-4" /> Vùng kiểm soát nguy hiểm (Danger Zone)
              </h4>
              <p className="text-[11px] text-family-textMuted mb-4 leading-relaxed">
                Khu vực này cho phép bạn làm sạch dữ liệu từng phần hoặc toàn bộ hệ thống. Các hành động này không thể hoàn tác, hãy chắc chắn trước khi thực hiện.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3 bg-red-50/50 border border-red-100 rounded-lg flex flex-col justify-between gap-3">
                  <div>
                    <h5 className="text-xs font-bold text-gray-800 mb-1">Khôi phục Ngân sách</h5>
                    <p className="text-[10px] text-gray-500">Xóa toàn bộ các mốc Lịch sử Kế hoạch Chi tiêu.</p>
                  </div>
                  <Button onClick={handleResetBudget} variant="outline" size="sm" className="border-red-200 text-red-600 hover:bg-red-50 text-[11px] self-start h-8 px-3">
                    Xóa Dữ liệu Ngân sách
                  </Button>
                </div>
                
                <div className="p-3 bg-red-50/50 border border-red-100 rounded-lg flex flex-col justify-between gap-3">
                  <div>
                    <h5 className="text-xs font-bold text-gray-800 mb-1">Khôi phục Thu nhập</h5>
                    <p className="text-[10px] text-gray-500">Xóa toàn bộ Lịch sử Thu nhập và danh mục Thu nhập.</p>
                  </div>
                  <Button onClick={handleResetIncome} variant="outline" size="sm" className="border-red-200 text-red-600 hover:bg-red-50 text-[11px] self-start h-8 px-3">
                    Xóa Dữ liệu Thu nhập
                  </Button>
                </div>

                <div className="p-3 bg-red-50/50 border border-red-100 rounded-lg flex flex-col justify-between gap-3">
                  <div>
                    <h5 className="text-xs font-bold text-gray-800 mb-1">Khôi phục Tài sản & Đầu tư</h5>
                    <p className="text-[10px] text-gray-500">Xóa sạch danh mục Tài sản, Giao dịch và Số dư quỹ.</p>
                  </div>
                  <Button onClick={handleResetPortfolio} variant="outline" size="sm" className="border-red-200 text-red-600 hover:bg-red-50 text-[11px] self-start h-8 px-3">
                    Xóa Dữ liệu Tài sản
                  </Button>
                </div>

                <div className="p-3 bg-red-50/50 border border-red-100 rounded-lg flex flex-col justify-between gap-3">
                  <div>
                    <h5 className="text-xs font-bold text-gray-800 mb-1">Khôi phục Giả định</h5>
                    <p className="text-[10px] text-gray-500">Trả Lạm phát, Lãi suất, Quỹ hưu trí... về cấu hình gốc.</p>
                  </div>
                  <Button onClick={handleResetAssumptions} variant="outline" size="sm" className="border-red-200 text-red-600 hover:bg-red-50 text-[11px] self-start h-8 px-3">
                    Khôi phục Tham số Giả định
                  </Button>
                </div>

                <div className="md:col-span-2 p-3 bg-red-100/50 border border-red-200 rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-sm">
                  <div>
                    <h5 className="text-xs font-bold text-red-800 mb-1">XÓA TOÀN BỘ HỆ THỐNG</h5>
                    <p className="text-[10px] text-red-600/80">Xóa SẠCH toàn bộ dữ liệu Ngân sách, Thu nhập, Tài sản về mốc Số 0. Không thể hoàn tác.</p>
                  </div>
                  <Button onClick={handleResetAll} variant="danger" size="sm" className="text-[11px] font-bold h-8 px-5 bg-red-600 hover:bg-red-700 whitespace-nowrap shrink-0">
                    Khôi phục Trạng thái Gốc
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Database metadata information */}
        <Card>
          <CardHeader>
            <CardTitle>Thông tin Cơ sở dữ liệu</CardTitle>
            <CardDescription>Chi tiết phiên bản lưu trữ hiện tại.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs text-family-textMuted">
            <div className="flex justify-between border-b border-family-accent/5 pb-2">
              <span>Phiên bản Schema:</span>
              <strong className="text-family-text">Phiên bản {schemaVersion}</strong>
            </div>
            <div className="flex justify-between border-b border-family-accent/5 pb-2">
              <span>Trạng thái lưu trữ:</span>
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> 100% Cloud Firestore
              </span>
            </div>
            <div className="flex justify-between border-b border-family-accent/5 pb-2">
              <span>Chu kỳ đồng bộ:</span>
              <span className="text-family-accent font-semibold flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> 5 giây (khi có người thao tác)
              </span>
            </div>
            <div className="flex justify-between border-b border-family-accent/5 pb-2">
              <span>Cơ chế đồng bộ:</span>
              <strong className="text-family-text">Hai chiều Chồng ↔ Vợ thời gian thực</strong>
            </div>
            <div className="flex justify-between border-b border-family-accent/5 pb-2">
              <span>Mốc cập nhật cuối:</span>
              <strong className="text-family-text">{formatSavedTime(lastSaved)}</strong>
            </div>
            {(() => {
              const metrics = computeDataGrowthMetrics(state);
              const barColor =
                metrics.status === 'critical'
                  ? 'bg-rose-500'
                  : metrics.status === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
              return (
                <div className="p-3 bg-stone-50/90 rounded-xl border border-stone-200/80 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-family-text">Dung lượng Cloud Document:</span>
                    <span className="font-bold text-family-text tabular-nums">
                      {metrics.totalKB} KB / {metrics.limitKB} KB ({metrics.usagePercent}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${Math.max(2, Math.min(100, metrics.usagePercent))}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-family-textMuted">
                    <span>Quỹ tích lũy: <strong className="text-family-text">{metrics.counts.sinkingFunds}</strong> ({metrics.sinkingFundsKB} KB)</span>
                    <span>Sự kiện: <strong className="text-family-text">{metrics.counts.lifeEvents}</strong></span>
                    <span>Mốc ngân sách: <strong className="text-family-text">{metrics.counts.budgetSchedules}</strong></span>
                    <span>Nhật ký: <strong className="text-family-text">{metrics.counts.systemLogs}</strong></span>
                  </div>
                </div>
              );
            })()}
            <div className="p-3 bg-family-bgDark/40 rounded-xl border border-family-accent/5 text-[10px] leading-relaxed">
              *Hệ thống vận hành 100% trên Cloud Firestore với chu kỳ đồng bộ 5s khi có người thao tác. Không lưu trữ dữ liệu vào bộ nhớ cục bộ (localStorage) để ngăn ngừa xung đột và đảm bảo hai vợ chồng luôn làm việc trên cùng một phiên bản thực tế duy nhất.
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
