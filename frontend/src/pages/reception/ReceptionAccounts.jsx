import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useHeader } from '../../context/HeaderContext';
import client from '../../api/client';
import AccountsCollectionView from '../../components/AccountsCollectionView';

const ReceptionAccounts = () => {
  const [refreshKey, setRefreshKey] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [checking, setChecking] = useState(true);

  const handleRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useHeader({
    title: 'Accounts & Closing',
    subtitle: 'Daily collection summary, credit bills, payment ledger & doctor-wise PDF reports',
    onRefresh: handleRefresh
  });

  useEffect(() => {
    let cancelled = false;
    client.get('/admin/hospital-settings')
      .then(({ data }) => {
        if (!cancelled && data?.exists && data?.data && data.data.receptionAccountsEnabled !== undefined) {
          setEnabled(Boolean(data.data.receptionAccountsEnabled));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    const onSettingsUpdated = (e) => {
      if (e?.detail && e.detail.receptionAccountsEnabled !== undefined) {
        setEnabled(Boolean(e.detail.receptionAccountsEnabled));
      }
    };
    window.addEventListener('hospital-settings-updated', onSettingsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener('hospital-settings-updated', onSettingsUpdated);
    };
  }, []);

  if (!checking && !enabled) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-10 bg-white rounded-2xl border border-orange-100 shadow-xs text-center space-y-3">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-base font-black text-gray-900">Accounts &amp; Closing Disabled in Reception</h2>
        <p className="text-xs text-gray-500 font-medium">
          Your hospital administrator has disabled Accounts &amp; Closing access in Reception via Hospital Settings.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <AccountsCollectionView
        endpoint="/patients/accounts-summary"
        refreshKey={refreshKey}
      />
    </div>
  );
};

export default ReceptionAccounts;
