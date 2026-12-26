import React, { useState, useEffect, useMemo } from 'react';
import { adminService } from '../adminService';

export default function WorkflowManagerView() {
  const [workflows, setWorkflows] = useState([]);
  const [activeHost, setActiveHost] = useState('https://cmpunktg37.app.n8n.cloud');
  const [selectedWf, setSelectedWf] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState('');

  // Category Switcher: 'video' (Kie.ai & Backup Video) | 'llm' (Master LLM Config Nodes)
  const [managerCategory, setManagerCategory] = useState('video');

  // Video Provider: 'primary' (Kie.ai) | 'backup' (Backup Video)
  const [videoProvider, setVideoProvider] = useState('primary');

  // LLM Node Target: 'all_primary' | 'all_backup' | specific node
  const [llmTarget, setLlmTarget] = useState('all_primary');

  // Dispatcher Action: 'append' | 'manage'
  const [actionTab, setActionTab] = useState('append');
  const [targetWorkflow, setTargetWorkflow] = useState('all');
  const [keysInput, setKeysInput] = useState('');
  const [removeKeysInput, setRemoveKeysInput] = useState('');
  const [appending, setAppending] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [logs, setLogs] = useState([]);
  const [isConsoleExpanded, setIsConsoleExpanded] = useState(true);

  // Filter & Search State
  const [keySearchTerm, setKeySearchTerm] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [togglingPublish, setTogglingPublish] = useState({});
  const [universalToggling, setUniversalToggling] = useState(null); // 'publish' | 'unpublish' | null
  const [detectingIds, setDetectingIds] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [expandedWfIds, setExpandedWfIds] = useState({});

  const toggleWfExpand = (wfId) => {
    setExpandedWfIds(prev => ({
      ...prev,
      [wfId]: !prev[wfId]
    }));
  };

  const toggleExpandAll = () => {
    const allExpanded = flagshipWorkflows.every(w => expandedWfIds[w.id]);
    const nextState = {};
    flagshipWorkflows.forEach(w => {
      nextState[w.id] = !allExpanded;
    });
    setExpandedWfIds(nextState);
  };

  const isLlm = managerCategory === 'llm';
  const isVoice = managerCategory === 'voice';
  const isCloudConvert = managerCategory === 'cloudconvert';
  const isZvid = managerCategory === 'zvid';
  const isVideo = managerCategory === 'video';
  const isBackup = videoProvider === 'backup';
  const isErrorRecovery = managerCategory === 'error_recovery';
  const isBalanceChecker = managerCategory === 'balance_checker';
  const isFailoverControls = managerCategory === 'failover_controls';

  // Balance & Health Manager State
  const [balanceService, setBalanceService] = useState('all');
  const [balanceWorkflow, setBalanceWorkflow] = useState('all');
  const [balanceResults, setBalanceResults] = useState([]);
  const [balanceSummary, setBalanceSummary] = useState(null);
  const [checkingBalances, setCheckingBalances] = useState(false);
  const [balanceSearchTerm, setBalanceSearchTerm] = useState('');
  const [balanceStatusFilter, setBalanceStatusFilter] = useState('all');
  const [balanceCreditFilter, setBalanceCreditFilter] = useState('all');
  const [balanceSortBy, setBalanceSortBy] = useState('default');
  const [selectedKeysToDelete, setSelectedKeysToDelete] = useState(new Set());
  const [deletingExhausted, setDeletingExhausted] = useState(false);
  const [inspectModalData, setInspectModalData] = useState(null);

  // Failover & Key Killswitch State
  const [failoverWorkflow, setFailoverWorkflow] = useState('all');
  const [failoverService, setFailoverService] = useState('all');
  const [failoverStatusFilter, setFailoverStatusFilter] = useState('all');
  const [failoverSearchTerm, setFailoverSearchTerm] = useState('');
  const [failoverSummary, setFailoverSummary] = useState({});
  const [failoverAllKeys, setFailoverAllKeys] = useState([]);
  const [failoverWorkflows, setFailoverWorkflows] = useState([]);
  const [loadingFailover, setLoadingFailover] = useState(false);
  const [updatingFailover, setUpdatingFailover] = useState(false);
  const [selectedFailoverKeys, setSelectedFailoverKeys] = useState(new Set());

  const fetchKeysBalance = async (svc = balanceService, wf = balanceWorkflow) => {
    setCheckingBalances(true);
    setLogs(prev => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] 🔍 Starting real-time API Key balance & quota inspection (${svc.toUpperCase()})...`
    ]);
    try {
      const res = await adminService.checkKeysBalance(svc, wf);
      if (res && res.success) {
        setBalanceResults(res.results || []);
        setBalanceSummary(res.summary || null);
        setSelectedKeysToDelete(new Set());
        setLogs(prev => [
          ...prev,
          `[${new Date().toLocaleTimeString()}] ✅ Verified ${res.summary?.totalChecked || 0} API keys. Active: ${res.summary?.activeCount || 0}, Exhausted: ${res.summary?.exhaustedCount || 0}, Invalid: ${res.summary?.invalidCount || 0}`
        ]);
        setToastMsg(`Verified ${res.summary?.totalChecked || 0} API keys successfully!`);
      } else {
        setToastMsg(`⚠️ Failed: ${res?.error || 'Unknown balance query error'}`);
      }
    } catch (err) {
      setToastMsg(`⚠️ Error: ${err.message}`);
    } finally {
      setCheckingBalances(false);
      setTimeout(() => setToastMsg(''), 5000);
    }
  };

  const handleDeleteExhausted = async (keys, svc = balanceService, wfTarget = balanceWorkflow) => {
    const list = Array.isArray(keys) ? keys : [keys];
    if (list.length === 0) {
      alert('Please select at least one key to delete.');
      return;
    }

    const wfDesc = wfTarget === 'all' ? `ALL ${flagshipWorkflows.length} Flagship Workflows` : `Workflow ${wfTarget}`;
    const confirmed = window.confirm(
      `⚠️ CONFIRM KEY PURGE:\n\n` +
      `Are you sure you want to permanently delete ${list.length} API key(s) from ${wfDesc} and MongoDB Atlas?\n\n` +
      `This action cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingExhausted(true);
    setLogs(prev => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] 🗑️ Purging ${list.length} key(s) from ${wfDesc}...`
    ]);

    // Optimistically remove deleted keys from local state immediately so UI table updates instantly
    const listSet = new Set(list);
    setBalanceResults(prev => prev.filter(item => !listSet.has(item.key)));
    setSelectedKeysToDelete(prev => {
      const next = new Set(prev);
      list.forEach(k => next.delete(k));
      return next;
    });
    setBalanceSummary(prev => {
      if (!prev) return null;
      return {
        ...prev,
        totalChecked: Math.max(0, prev.totalChecked - list.length)
      };
    });

    try {
      const res = await adminService.deleteExhaustedKeys(svc, list, wfTarget);
      if (res && res.success) {
        setLogs(prev => [
          ...prev,
          `[${new Date().toLocaleTimeString()}] ✅ ${res.message}`
        ]);
        setToastMsg(`✅ Purged ${list.length} key(s) successfully!`);
        fetchKeysBalance(balanceService, balanceWorkflow);
        fetchWorkflows(true);
      } else {
        setToastMsg(`⚠️ Error: ${res?.error || 'Failed to delete keys'}`);
        // Restore actual server state if delete failed
        fetchKeysBalance(balanceService, balanceWorkflow);
      }
    } catch (err) {
      setToastMsg(`⚠️ Error: ${err.message}`);
      fetchKeysBalance(balanceService, balanceWorkflow);
    } finally {
      setDeletingExhausted(false);
      setTimeout(() => setToastMsg(''), 5000);
    }
  };

  const toggleSelectKeyToDelete = (key) => {
    setSelectedKeysToDelete(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllFilteredKeys = (filteredList) => {
    if (selectedKeysToDelete.size === filteredList.length) {
      setSelectedKeysToDelete(new Set());
    } else {
      setSelectedKeysToDelete(new Set(filteredList.map(r => r.key)));
    }
  };

  const fetchFailoverStatus = async (wf = failoverWorkflow, svc = failoverService) => {
    setLoadingFailover(true);
    setLogs(prev => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] 🔍 Scanning workflow nodes for active and commented API keys (${svc.toUpperCase()})...`
    ]);
    try {
      const res = await adminService.getKeyFailoverStatus(wf, svc);
      if (res && res.success) {
        setFailoverSummary(res.providerSummary || {});
        setFailoverAllKeys(res.allKeys || []);
        setFailoverWorkflows(res.workflows || []);
        setSelectedFailoverKeys(new Set());
        setLogs(prev => [
          ...prev,
          `[${new Date().toLocaleTimeString()}] ✅ Scanned ${res.allKeys?.length || 0} API keys across workflow nodes.`
        ]);
      } else {
        setToastMsg(`⚠️ Failed to scan keys: ${res?.error || 'Unknown error'}`);
      }
    } catch (err) {
      setToastMsg(`⚠️ Error: ${err.message}`);
    } finally {
      setLoadingFailover(false);
    }
  };

  const handleToggleFailover = async (mode, targetService = failoverService, targetKeysList = []) => {
    const isComment = mode.startsWith('comment');
    const isUncomment = mode.startsWith('uncomment');
    const actionLabel = isComment
      ? 'COMMENT OUT (FORCE FAILOVER)'
      : (isUncomment ? 'UNCOMMENT (RESTORE)' : 'TOGGLE COMMENT STATE');

    const wfDesc = failoverWorkflow === 'all' ? `ALL ${flagshipWorkflows.length} Flagship Workflows` : `Workflow ${failoverWorkflow}`;
    const svcDesc = targetService === 'all' ? 'All Providers' : targetService.toUpperCase();

    const confirmMsg =
      `⚠️ CONFIRM ${actionLabel}:\n\n` +
      `Target: ${wfDesc} • Provider: ${svcDesc}\n` +
      `Mode: ${mode}\n` +
      (targetKeysList.length > 0 ? `Selected Keys: ${targetKeysList.length} key(s)\n\n` : `All keys for this provider.\n\n`) +
      (isComment
        ? `⚡ NOTICE: Commenting out keys will cause this provider to intentionally fail at runtime, automatically forcing the workflow to route execution to the fallback / backup provider!\n\n`
        : `✅ Restoring keys will re-enable normal operations for this provider.\n\n`) +
      `Do you want to proceed?`;

    const confirmed = window.confirm(confirmMsg);
    if (!confirmed) return;

    setUpdatingFailover(true);
    setLogs(prev => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] ⚡ Applying failover override (${mode}) on ${svcDesc} in ${wfDesc}...`
    ]);

    try {
      const res = await adminService.toggleKeyFailover({
        workflowId: failoverWorkflow,
        service: targetService,
        mode,
        targetKeys: targetKeysList
      });

      if (res && res.success) {
        setLogs(prev => [
          ...prev,
          `[${new Date().toLocaleTimeString()}] ✅ ${res.message}`
        ]);
        setToastMsg(`✅ Failover override applied! (${res.totalNodesUpdated} nodes updated)`);
        fetchFailoverStatus(failoverWorkflow, failoverService);
        fetchWorkflows(true);
      } else {
        setToastMsg(`⚠️ Error: ${res?.error || 'Failed to update workflow keys'}`);
      }
    } catch (err) {
      setToastMsg(`⚠️ Error: ${err.message}`);
    } finally {
      setUpdatingFailover(false);
      setTimeout(() => setToastMsg(''), 5000);
    }
  };

  const toggleSelectFailoverKey = (key) => {
    setSelectedFailoverKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllFilteredFailoverKeys = (filteredList) => {
    if (selectedFailoverKeys.size === filteredList.length) {
      setSelectedFailoverKeys(new Set());
    } else {
      setSelectedFailoverKeys(new Set(filteredList.map(r => r.key)));
    }
  };

  // Error & Recovery Center State
  const [errorSettings, setErrorSettings] = useState({
    enabled: true,
    directN8nStatusCheck: true,
    retryCooldownMinutes: 5,
    stallTimeoutMinutes: 120,
    autoRefundCredits: true,
    friendlyErrorMessage: "Our AI rendering engine encountered an unexpected hiccup while processing your video. Don't worry — your credit has been 100% preserved and you can retry in 5 minutes."
  });
  const [loadingErrorSettings, setLoadingErrorSettings] = useState(false);
  const [savingErrorSettings, setSavingErrorSettings] = useState(false);
  const [failedExecutions, setFailedExecutions] = useState([]);
  const [loadingFailures, setLoadingFailures] = useState(false);
  const [retryingThreadId, setRetryingThreadId] = useState(null);
  const [refundingUser, setRefundingUser] = useState(null);

  const fetchErrorSettings = async () => {
    setLoadingErrorSettings(true);
    try {
      const res = await adminService.getErrorRecoverySettings();
      if (res && res.success && res.settings) {
        setErrorSettings(res.settings);
      }
    } catch (e) {
      console.warn('Error fetching recovery settings:', e.message);
    } finally {
      setLoadingErrorSettings(false);
    }
  };

  const fetchFailedExecutions = async () => {
    setLoadingFailures(true);
    try {
      const res = await adminService.getFailedExecutions(30);
      if (res && res.success && res.failures) {
        setFailedExecutions(res.failures);
      }
    } catch (e) {
      console.warn('Error fetching failed executions:', e.message);
    } finally {
      setLoadingFailures(false);
    }
  };

  const handleSaveErrorSettings = async () => {
    setSavingErrorSettings(true);
    try {
      const res = await adminService.updateErrorRecoverySettings(errorSettings);
      if (res && res.success) {
        setToastMsg('✅ Error & Recovery settings saved successfully!');
      } else {
        setToastMsg(`⚠️ Error: ${res?.error || 'Failed to save settings'}`);
      }
    } catch (e) {
      setToastMsg(`⚠️ Error: ${e.message}`);
    } finally {
      setSavingErrorSettings(false);
    }
  };

  const handleAdminForceRetry = async (threadId) => {
    if (!window.confirm(`Force immediate retry for thread ${threadId}? This will reset failure state and daily quota.`)) return;
    setRetryingThreadId(threadId);
    try {
      const res = await adminService.adminForceRetry(threadId);
      if (res && res.success) {
        setToastMsg(`✅ Thread ${threadId} reset for immediate execution!`);
        fetchFailedExecutions();
      } else {
        setToastMsg(`⚠️ Retry failed: ${res?.error}`);
      }
    } catch (e) {
      setToastMsg(`⚠️ Retry failed: ${e.message}`);
    } finally {
      setRetryingThreadId(null);
    }
  };

  const handleAdminRefundQuota = async (userId, userEmail) => {
    if (!window.confirm(`Refund daily quota for user ${userEmail || userId}?`)) return;
    setRefundingUser(userEmail || userId);
    try {
      const res = await adminService.adminRefundQuota(userId, userEmail);
      if (res && res.success) {
        setToastMsg(`✅ ${res.message || 'User quota refunded successfully!'}`);
        fetchFailedExecutions();
      } else {
        setToastMsg(`⚠️ Refund failed: ${res?.error}`);
      }
    } catch (e) {
      setToastMsg(`⚠️ Refund failed: ${e.message}`);
    } finally {
      setRefundingUser(null);
    }
  };

  // Protected Workflows State & Handlers
  const [protectedWorkflows, setProtectedWorkflows] = useState([]);
  const [errorWorkflowId, setErrorWorkflowId] = useState('QUdhjjLzID1ZQ0al');
  const [loadingProtectedWorkflows, setLoadingProtectedWorkflows] = useState(false);
  const [customWfIdInput, setCustomWfIdInput] = useState('');
  const [protectingWfId, setProtectingWfId] = useState(null);
  const [workflowSearchTerm, setWorkflowSearchTerm] = useState('');

  const fetchProtectedWorkflows = async () => {
    setLoadingProtectedWorkflows(true);
    try {
      const res = await adminService.getProtectedWorkflows();
      if (res && res.success && res.workflows) {
        setProtectedWorkflows(res.workflows);
        if (res.errorWorkflowId) setErrorWorkflowId(res.errorWorkflowId);
      }
    } catch (e) {
      console.warn('Error fetching protected workflows:', e.message);
    } finally {
      setLoadingProtectedWorkflows(false);
    }
  };

  const handleToggleProtection = async (workflowId, currentProtected, workflowName) => {
    const actionName = currentProtected ? 'Detach Universal Error Shield from' : 'Attach Universal Error Shield to';
    if (!window.confirm(`${actionName} "${workflowName || workflowId}"?`)) return;
    setProtectingWfId(workflowId);
    try {
      const res = await adminService.toggleWorkflowProtection(workflowId, !currentProtected);
      if (res && res.success) {
        setToastMsg(`✅ ${res.message}`);
        fetchProtectedWorkflows();
      } else {
        setToastMsg(`⚠️ Error: ${res?.error || 'Failed to update workflow'}`);
      }
    } catch (e) {
      setToastMsg(`⚠️ Error: ${e.message}`);
    } finally {
      setProtectingWfId(null);
    }
  };

  const handleAddCustomWorkflow = async (e) => {
    e?.preventDefault();
    const wfId = customWfIdInput.trim();
    if (!wfId) return;
    setProtectingWfId(wfId);
    try {
      const res = await adminService.toggleWorkflowProtection(wfId, true);
      if (res && res.success) {
        setToastMsg(`✅ ${res.message}`);
        setCustomWfIdInput('');
        fetchProtectedWorkflows();
      } else {
        setToastMsg(`⚠️ Error: ${res?.error || 'Failed to protect workflow'}`);
      }
    } catch (e) {
      setToastMsg(`⚠️ Error: ${e.message}`);
    } finally {
      setProtectingWfId(null);
    }
  };

  const providerLabel = useMemo(() => {
    if (managerCategory === 'error_recovery') return 'Error & Recovery Center';
    if (managerCategory === 'video') {
      return isBackup ? 'Backup Video' : 'Kie.ai Primary Video';
    }
    if (managerCategory === 'llm') {
      return llmTarget === 'all_primary'
        ? 'All Primary LLM Nodes'
        : llmTarget === 'all_backup'
          ? 'All Backup LLM Nodes'
          : llmTarget;
    }
    if (managerCategory === 'voice') return 'json2video Voiceover Engine';
    if (managerCategory === 'cloudconvert') return 'CloudConvert Audio Bridge';
    if (managerCategory === 'zvid') return 'Zvid 75s Render Engine';
    return 'Provider';
  }, [managerCategory, isBackup, llmTarget]);

  const providerAccent = useMemo(() => {
    if (managerCategory === 'error_recovery') return '#ef4444';
    if (managerCategory === 'video') {
      return isBackup ? 'var(--admin-accent-purple, #8b5cf6)' : 'var(--admin-accent-cyan, #06b6d4)';
    }
    if (managerCategory === 'llm') {
      return (llmTarget === 'all_primary' || llmTarget.includes('Primary') || llmTarget.includes('Topic Analyzer LLM Master'))
        ? '#10b981'
        : '#f59e0b';
    }
    if (managerCategory === 'voice') return '#ec4899';
    if (managerCategory === 'cloudconvert') return '#3b82f6';
    if (managerCategory === 'zvid') return '#f43f5e';
    return 'var(--admin-accent-cyan, #06b6d4)';
  }, [managerCategory, isBackup, llmTarget]);

  const nodeTargetName = useMemo(() => {
    if (managerCategory === 'video') {
      return isBackup ? 'Config: Backup Video Master 1..5' : 'Config: Primary Video Master 1..5';
    }
    if (managerCategory === 'llm') {
      return llmTarget === 'all_primary'
        ? 'Config: Primary LLM Master & Config: Topic Analyzer LLM Master'
        : llmTarget === 'all_backup'
          ? 'Config: Backup LLM Master, Strategy Backup & Topic Analyzer Backup'
          : llmTarget;
    }
    if (managerCategory === 'voice') return 'Config: json2video Keys (Voiceover / ElevenLabs)';
    if (managerCategory === 'cloudconvert') return 'Config: CloudConvert Master (Dual-Voice to MP3)';
    if (managerCategory === 'zvid') return 'Config: Zvid Master (Multi-Track 75s Render Engine)';
    return 'Config Node';
  }, [managerCategory, isBackup, llmTarget]);

  const fetchWorkflows = async (syncCloud = false) => {
    if (syncCloud) setSyncingCloud(true);
    else setLoading(true);
    try {
      const res = await adminService.getWorkflows(syncCloud);
      if (res.success && res.data) {
        const wfs = res.data.workflows || [];
        setWorkflows(wfs);
        setActiveHost(res.data.activeHost || 'https://cmpunktg37.app.n8n.cloud');
        if (wfs.length > 0) {
          if (!selectedWf) {
            setSelectedWf(wfs[0]);
          } else {
            const currentSelected = wfs.find(w => w.id === selectedWf.id) || wfs[0];
            setSelectedWf(currentSelected);
          }
        }
      }
    } catch (e) {
      console.warn('Failed to fetch workflows:', e.message);
    } finally {
      setLoading(false);
      setSyncingCloud(false);
    }
  };

  useEffect(() => {
    fetchWorkflows(true);
  }, []);

  // Compute KPI Totals across all Flagship Production Workflows
  const flagshipWorkflows = useMemo(() => {
    return workflows.filter(w => !['story-approval', 'youtube-upload'].includes(w.id));
  }, [workflows]);
  
  const liveCount = useMemo(() => {
    return flagshipWorkflows.filter(w => w.published !== false && w.status === 'ACTIVE').length;
  }, [flagshipWorkflows]);

  const totalPrimaryKeys = useMemo(() => {
    const set = new Set();
    flagshipWorkflows.forEach(w => {
      if (Array.isArray(w.kieKeys)) w.kieKeys.forEach(k => set.add(k));
    });
    return set.size;
  }, [flagshipWorkflows]);

  const totalBackupKeys = useMemo(() => {
    const set = new Set();
    flagshipWorkflows.forEach(w => {
      if (Array.isArray(w.backupKeys)) w.backupKeys.forEach(k => set.add(k));
    });
    return set.size;
  }, [flagshipWorkflows]);

  const totalPrimaryLlmKeys = useMemo(() => {
    const set = new Set();
    flagshipWorkflows.forEach(w => {
      if (Array.isArray(w.primaryLlmKeys)) w.primaryLlmKeys.forEach(k => set.add(k));
      if (Array.isArray(w.topicAnalyzerLlmKeys)) w.topicAnalyzerLlmKeys.forEach(k => set.add(k));
    });
    return set.size;
  }, [flagshipWorkflows]);

  const totalBackupLlmKeys = useMemo(() => {
    const set = new Set();
    flagshipWorkflows.forEach(w => {
      if (Array.isArray(w.backupLlmKeys)) w.backupLlmKeys.forEach(k => set.add(k));
      if (Array.isArray(w.strategyBackupLlmKeys)) w.strategyBackupLlmKeys.forEach(k => set.add(k));
      if (Array.isArray(w.topicAnalyzerBackupLlmKeys)) w.topicAnalyzerBackupLlmKeys.forEach(k => set.add(k));
    });
    return set.size;
  }, [flagshipWorkflows]);

  const totalJ2vKeys = useMemo(() => {
    const set = new Set();
    flagshipWorkflows.forEach(w => {
      if (Array.isArray(w.j2vKeys)) w.j2vKeys.forEach(k => set.add(k));
    });
    return set.size;
  }, [flagshipWorkflows]);

  const totalCloudConvertKeys = useMemo(() => {
    const set = new Set();
    flagshipWorkflows.forEach(w => {
      if (Array.isArray(w.cloudConvertKeys)) w.cloudConvertKeys.forEach(k => set.add(k));
    });
    return set.size;
  }, [flagshipWorkflows]);

  const totalZvidKeys = useMemo(() => {
    const set = new Set();
    flagshipWorkflows.forEach(w => {
      if (Array.isArray(w.zvidKeys)) w.zvidKeys.forEach(k => set.add(k));
    });
    return set.size;
  }, [flagshipWorkflows]);

  // Active Keys pool for the currently selected target and active provider
  const activeDisplayKeys = useMemo(() => {
    if (managerCategory === 'video') {
      if (targetWorkflow === 'all') {
        const set = new Set();
        flagshipWorkflows.forEach(wf => {
          const arr = isBackup ? wf.backupKeys : wf.kieKeys;
          if (Array.isArray(arr)) arr.forEach(k => set.add(k));
        });
        return Array.from(set);
      } else {
        const targetWf = flagshipWorkflows.find(w => w.id === targetWorkflow);
        const arr = isBackup ? targetWf?.backupKeys : targetWf?.kieKeys;
        return Array.isArray(arr) ? arr : [];
      }
    } else if (managerCategory === 'llm') {
      const getKeysForWfAndTarget = (wf) => {
        if (!wf) return [];
        if (llmTarget === 'all_primary') {
          const set = new Set([...(wf.primaryLlmKeys || []), ...(wf.topicAnalyzerLlmKeys || [])]);
          return Array.from(set);
        }
        if (llmTarget === 'all_backup') {
          const set = new Set([
            ...(wf.backupLlmKeys || []),
            ...(wf.strategyBackupLlmKeys || []),
            ...(wf.topicAnalyzerBackupLlmKeys || [])
          ]);
          return Array.from(set);
        }
        if (llmTarget === 'Config: Primary LLM Master' || llmTarget === 'Config: Critic LLM Master (Primary)') {
          return wf.primaryLlmKeys || [];
        }
        if (llmTarget === 'Config: Backup LLM Master' || llmTarget === 'Config: Critic LLM Master (Backup)') {
          return wf.backupLlmKeys || [];
        }
        if (llmTarget === 'Config: Strategy Backup LLM Master') {
          return wf.strategyBackupLlmKeys || [];
        }
        if (llmTarget === 'Config: Topic Analyzer LLM Master') {
          return wf.topicAnalyzerLlmKeys || [];
        }
        if (llmTarget === 'Config: Topic Analyzer Backup LLM Master') {
          return wf.topicAnalyzerBackupLlmKeys || [];
        }
        return wf.primaryLlmKeys || [];
      };

      if (targetWorkflow === 'all') {
        const set = new Set();
        flagshipWorkflows.forEach(wf => {
          const arr = getKeysForWfAndTarget(wf);
          if (Array.isArray(arr)) arr.forEach(k => set.add(k));
        });
        return Array.from(set);
      } else {
        const targetWf = flagshipWorkflows.find(w => w.id === targetWorkflow);
        return getKeysForWfAndTarget(targetWf);
      }
    } else if (managerCategory === 'voice') {
      if (targetWorkflow === 'all') {
        const set = new Set();
        flagshipWorkflows.forEach(wf => {
          if (Array.isArray(wf.j2vKeys)) wf.j2vKeys.forEach(k => set.add(k));
        });
        return Array.from(set);
      } else {
        const targetWf = flagshipWorkflows.find(w => w.id === targetWorkflow);
        return Array.isArray(targetWf?.j2vKeys) ? targetWf.j2vKeys : [];
      }
    } else if (managerCategory === 'cloudconvert') {
      if (targetWorkflow === 'all') {
        const set = new Set();
        flagshipWorkflows.forEach(wf => {
          if (Array.isArray(wf.cloudConvertKeys)) wf.cloudConvertKeys.forEach(k => set.add(k));
        });
        return Array.from(set);
      } else {
        const targetWf = flagshipWorkflows.find(w => w.id === targetWorkflow);
        return Array.isArray(targetWf?.cloudConvertKeys) ? targetWf.cloudConvertKeys : [];
      }
    } else if (managerCategory === 'zvid') {
      if (targetWorkflow === 'all') {
        const set = new Set();
        flagshipWorkflows.forEach(wf => {
          if (Array.isArray(wf.zvidKeys)) wf.zvidKeys.forEach(k => set.add(k));
        });
        return Array.from(set);
      } else {
        const targetWf = flagshipWorkflows.find(w => w.id === targetWorkflow);
        return Array.isArray(targetWf?.zvidKeys) ? targetWf.zvidKeys : [];
      }
    }
    return [];
  }, [flagshipWorkflows, targetWorkflow, managerCategory, isBackup, llmTarget]);

  const filteredActiveKeys = useMemo(() => {
    if (!keySearchTerm.trim()) return activeDisplayKeys;
    const term = keySearchTerm.toLowerCase().trim();
    return activeDisplayKeys.filter(k => k.toLowerCase().includes(term));
  }, [activeDisplayKeys, keySearchTerm]);

  const getNumericCredit = (item) => {
    if (!item) return 0;
    if (typeof item.balance === 'number' && !isNaN(item.balance)) return item.balance;
    if (typeof item.balance === 'string') {
      const num = parseFloat(item.balance.replace(/[^0-9.-]/g, ''));
      if (!isNaN(num)) return num;
    }
    return 0;
  };

  const creditStats = useMemo(() => {
    let countGte80 = 0;
    let countGte40 = 0;
    let countBetween40_80 = 0;
    (balanceResults || []).forEach(item => {
      const c = getNumericCredit(item);
      if (c >= 80) countGte80++;
      if (c >= 40) countGte40++;
      if (c >= 40 && c < 80) countBetween40_80++;
    });
    return {
      gte80: countGte80,
      gte40: countGte40,
      between40_80: countBetween40_80
    };
  }, [balanceResults]);

  // Balance & Health Manager filtered results & multi-criteria sorting
  const filteredBalanceResults = useMemo(() => {
    let list = balanceResults.filter(item => {
      const credits = getNumericCredit(item);

      // Status / Category Tab Filter (including >=80 and >=40 credit categories)
      if (balanceStatusFilter === 'gte80') {
        if (credits < 80) return false;
      } else if (balanceStatusFilter === 'gte40') {
        if (credits < 40) return false;
      } else if (balanceStatusFilter !== 'all' && item.status !== balanceStatusFilter) {
        return false;
      }

      // Dedicated Credit Category Dropdown Filter
      if (balanceCreditFilter === 'gte80') {
        if (credits < 80) return false;
      } else if (balanceCreditFilter === 'gte40') {
        if (credits < 40) return false;
      } else if (balanceCreditFilter === 'between40_80') {
        if (credits < 40 || credits >= 80) return false;
      } else if (balanceCreditFilter === 'lt40') {
        if (credits >= 40 || credits <= 0) return false;
      } else if (balanceCreditFilter === 'zero') {
        if (credits > 0) return false;
      }

      // Search Filter
      if (balanceSearchTerm) {
        const q = balanceSearchTerm.toLowerCase();
        const matchesKey = item.key?.toLowerCase().includes(q) || item.maskedKey?.toLowerCase().includes(q);
        const matchesService = item.serviceLabel?.toLowerCase().includes(q) || item.service?.toLowerCase().includes(q);
        const matchesWf = item.workflows?.some(w => w.toLowerCase().includes(q));
        if (!matchesKey && !matchesService && !matchesWf) return false;
      }
      return true;
    });

    // Multi-criteria sorting
    if (balanceSortBy === 'credits_desc') {
      list = [...list].sort((a, b) => getNumericCredit(b) - getNumericCredit(a));
    } else if (balanceSortBy === 'credits_asc') {
      list = [...list].sort((a, b) => getNumericCredit(a) - getNumericCredit(b));
    } else if (balanceSortBy === 'status') {
      const statusOrder = { active: 1, low: 2, exhausted: 3, invalid: 4, unknown: 5 };
      list = [...list].sort((a, b) => (statusOrder[a.status] || 99) - (statusOrder[b.status] || 99));
    } else if (balanceSortBy === 'service') {
      list = [...list].sort((a, b) => (a.serviceLabel || '').localeCompare(b.serviceLabel || ''));
    }

    return list;
  }, [balanceResults, balanceStatusFilter, balanceCreditFilter, balanceSearchTerm, balanceSortBy]);

  // Failover & Key Killswitch filtered results
  const filteredFailoverKeys = useMemo(() => {
    return failoverAllKeys.filter(item => {
      if (failoverService !== 'all' && item.service !== failoverService) {
        return false;
      }
      const st = item.failoverState || (item.isCommented ? 'commented' : (item.isPartial ? 'partial' : 'active'));
      if (failoverStatusFilter === 'active' && st !== 'active') {
        return false;
      }
      if (failoverStatusFilter === 'commented' && st !== 'commented') {
        return false;
      }
      if (failoverStatusFilter === 'partial' && st !== 'partial') {
        return false;
      }
      if (failoverSearchTerm) {
        const q = failoverSearchTerm.toLowerCase();
        const matchesKey = item.key?.toLowerCase().includes(q) || item.maskedKey?.toLowerCase().includes(q);
        const matchesService = item.serviceLabel?.toLowerCase().includes(q) || item.service?.toLowerCase().includes(q);
        const matchesNode = item.nodeNames?.some(n => n.toLowerCase().includes(q));
        const matchesWf = item.workflows?.some(w => w.toLowerCase().includes(q));
        if (!matchesKey && !matchesService && !matchesNode && !matchesWf) return false;
      }
      return true;
    });
  }, [failoverAllKeys, failoverService, failoverStatusFilter, failoverSearchTerm]);

  // Detected key counts for inputs
  const detectedAppendCount = useMemo(() => {
    return keysInput
      .split(/[\r\n,;\s]+/)
      .map(k => k.replace(/["'\[\]]/g, '').trim())
      .filter(k => k.length > 5).length;
  }, [keysInput]);

  const detectedRemoveCount = useMemo(() => {
    return removeKeysInput
      .split(/[\r\n,;\s]+/)
      .map(k => k.replace(/["'\[\]]/g, '').trim())
      .filter(k => k.length > 5).length;
  }, [removeKeysInput]);

  // Helper: Append formatted log to MCP console
  const addLog = (type, message) => {
    const icon = type === 'action' ? '🚀' : type === 'success' ? '✅' : '⚠️';
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${icon} ${message}`]);
  };

  // 1. Toggle Workflow Publish / Unpublish via MCP
  const handleTogglePublish = async (e, wf) => {
    e.stopPropagation();
    const shouldPublish = !wf.published;
    const actionLabel = shouldPublish ? 'Publish (Activate)' : 'Unpublish (Draft)';
    const confirmed = window.confirm(`Confirm: ${actionLabel} workflow "${wf.name}" (${wf.id}) in n8n Cloud?`);
    if (!confirmed) return;

    setTogglingPublish(prev => ({ ...prev, [wf.id]: true }));
    try {
      const res = await adminService.toggleWorkflowPublish(wf.id, shouldPublish);
      if (res.success) {
        setToastMsg(`✅ Workflow "${wf.name}" is now ${res.status}!`);
        setWorkflows(prev => prev.map(item => {
          if (item.id === wf.id) {
            return {
              ...item,
              published: shouldPublish,
              status: shouldPublish ? 'ACTIVE' : 'DRAFT'
            };
          }
          return item;
        }));
      } else {
        setToastMsg(`⚠️ Error: ${res.error || 'Failed to toggle publish status'}`);
      }
    } catch (err) {
      setToastMsg(`⚠️ Error: ${err.message}`);
    } finally {
      setTogglingPublish(prev => ({ ...prev, [wf.id]: false }));
      setTimeout(() => setToastMsg(''), 5000);
    }
  };

  // 1B. Universal Publish / Unpublish ALL Workflows via MCP
  const handleUniversalPublish = async (shouldPublish) => {
    const actionLabel = shouldPublish ? 'PUBLISH & ACTIVATE' : 'UNPUBLISH (Draft mode)';
    const totalWfs = flagshipWorkflows.length || 12;
    const warning = shouldPublish
      ? `Confirm: Are you sure you want to PUBLISH all ${totalWfs} production workflows in n8n Cloud? This will make all webhook triggers live.`
      : `⚠️ Confirm: Are you sure you want to UNPUBLISH all ${totalWfs} production workflows in n8n Cloud? Webhook triggers will be paused until re-published.`;

    if (!window.confirm(warning)) return;

    setUniversalToggling(shouldPublish ? 'publish' : 'unpublish');
    const allTogglingMap = {};
    flagshipWorkflows.forEach(wf => { allTogglingMap[wf.id] = true; });
    setTogglingPublish(allTogglingMap);

    try {
      addLog('action', `Dispatched Universal ${actionLabel} command across all ${totalWfs} production workflows in n8n Cloud...`);
      const res = await adminService.universalTogglePublish(shouldPublish);
      if (res && res.success) {
        setToastMsg(shouldPublish
          ? `🚀 Universal Publish Complete! All ${totalWfs} production workflows are live in n8n Cloud.`
          : `⏸️ Universal Unpublish Complete! All ${totalWfs} workflows are set to Draft mode in n8n Cloud.`
        );
        addLog('success', res.message || `Universal ${actionLabel} applied successfully across all ${totalWfs} workflows.`);

        setWorkflows(prev => prev.map(item => ({
          ...item,
          published: shouldPublish,
          status: shouldPublish ? 'ACTIVE' : 'DRAFT'
        })));

        fetchWorkflows(true);
      } else {
        const errText = res?.error || 'Failed to toggle all workflows';
        setToastMsg(`⚠️ Universal toggle error: ${errText}`);
        addLog('error', `Universal ${actionLabel} failed: ${errText}`);
      }
    } catch (err) {
      console.error('[Universal Toggle Publish Error]', err);
      setToastMsg(`⚠️ Universal toggle error: ${err.message}`);
      addLog('error', `Universal ${actionLabel} exception: ${err.message}`);
    } finally {
      setUniversalToggling(null);
      setTogglingPublish({});
      setTimeout(() => setToastMsg(''), 6000);
    }
  };

  // 2. Append API Keys
  const handleAppendKeys = async (e) => {
    e.preventDefault();
    const cleanKeys = keysInput
      .split(/[\r\n,;\s]+/)
      .map(k => k.replace(/["'\[\]]/g, '').trim())
      .filter(k => k.length > 5);

    if (cleanKeys.length === 0) {
      alert(`Please enter at least one valid ${providerLabel} API key.`);
      return;
    }

    const targetDesc = targetWorkflow === 'all'
      ? `ALL ${workflows.length || 14} flagship workflows simultaneously`
      : `workflow "${workflows.find(w => w.id === targetWorkflow)?.name || targetWorkflow}"`;

    const confirmed = window.confirm(
      `Confirm appending ${cleanKeys.length} new ${providerLabel} API keys to ${targetDesc}?\n\n` +
      `• Target Node(s): ${nodeTargetName}\n` +
      `• These keys will be added to the existing keys.\n` +
      `• Existing keys will be 100% PRESERVED.\n` +
      `• Keys will be backed up to MongoDB Atlas.`
    );
    if (!confirmed) return;

    setAppending(true);
    setLogs(prev => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] 🚀 Initiating ${providerLabel} cloud synchronization...`,
      `[${new Date().toLocaleTimeString()}] Target: ${targetDesc}`,
      `[${new Date().toLocaleTimeString()}] Target Node(s): ${nodeTargetName}`,
      `[${new Date().toLocaleTimeString()}] Keys to inject: ${cleanKeys.length} keys`,
      `[${new Date().toLocaleTimeString()}] Connecting to n8n Cloud MCP Server at ${activeHost}...`
    ]);

    try {
      let res;
      if (managerCategory === 'video') {
        res = await adminService.appendVideoKeys(targetWorkflow, cleanKeys, videoProvider);
      } else if (managerCategory === 'llm') {
        res = await adminService.appendLlmKeys(targetWorkflow, cleanKeys, llmTarget);
      } else if (managerCategory === 'voice') {
        res = await adminService.appendJ2vKeys(targetWorkflow, cleanKeys);
      } else if (managerCategory === 'cloudconvert') {
        res = await adminService.appendCloudConvertKeys(targetWorkflow, cleanKeys);
      } else if (managerCategory === 'zvid') {
        res = await adminService.appendZvidKeys(targetWorkflow, cleanKeys);
      }

      if (res.success && Array.isArray(res.results)) {
        const newLogs = [];
        res.results.forEach(r => {
          if (r.success) {
            if (r.nodeDetails && r.nodeDetails.length > 0) {
              r.nodeDetails.forEach(nd => {
                newLogs.push(`[${new Date().toLocaleTimeString()}] ✅ ${r.name}: ${nd.nodeName} -> Added ${nd.addedCount} new keys. Total active: ${nd.totalCount} keys.`);
              });
            } else {
              newLogs.push(`[${new Date().toLocaleTimeString()}] ✅ ${r.name} (${r.workflowId}): Added ${r.addedCount || cleanKeys.length} new keys. Total active: ${r.totalKeyCount || '?'} keys across ${r.nodesUpdated} Master config nodes.`);
            }
          } else {
            newLogs.push(`[${new Date().toLocaleTimeString()}] ❌ ${r.name} (${r.workflowId}): Failed - ${r.error}`);
          }
        });
        newLogs.push(`[${new Date().toLocaleTimeString()}] 💾 Master key pool safely synchronized with MongoDB Atlas.`);
        newLogs.push(`[${new Date().toLocaleTimeString()}] 🎉 Cloud sync complete!`);
        setLogs(prev => [...prev, ...newLogs]);
        setToastMsg(`✅ Appended ${cleanKeys.length} ${providerLabel} keys successfully!`);
        setKeysInput('');
        fetchWorkflows(true);
      } else {
        setLogs(prev => [
          ...prev,
          `[${new Date().toLocaleTimeString()}] ⚠️ Sync failed: ${res.error || 'Unknown error'}`
        ]);
        setToastMsg(`⚠️ Error: ${res.error || 'Failed to append keys'}`);
      }
    } catch (err) {
      setLogs(prev => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] ⚠️ Network exception: ${err.message}`
      ]);
      setToastMsg(`⚠️ Error: ${err.message}`);
    } finally {
      setAppending(false);
      setTimeout(() => setToastMsg(''), 6000);
    }
  };

  // 3. Remove API Keys
  const handleRemoveKeys = async (keysToRemove, sourceLabel = 'selected') => {
    const cleanKeys = (Array.isArray(keysToRemove) ? keysToRemove : [keysToRemove])
      .map(k => String(k).replace(/["'\[\]]/g, '').trim())
      .filter(k => k.length > 5);

    if (cleanKeys.length === 0) {
      alert(`Please specify at least one valid ${providerLabel} API key to remove.`);
      return;
    }

    const targetDesc = targetWorkflow === 'all'
      ? `ALL ${workflows.length || 14} flagship workflows simultaneously`
      : `workflow "${workflows.find(w => w.id === targetWorkflow)?.name || targetWorkflow}"`;

    const summaryText = cleanKeys.length === 1
      ? `Key "${cleanKeys[0]}"`
      : `${cleanKeys.length} keys (${cleanKeys[0].slice(0, 8)}...)`;

    const confirmed = window.confirm(
      `⚠️ CONFIRM ${providerLabel.toUpperCase()} KEY REMOVAL:\n\n` +
      `Are you sure you want to remove ${summaryText} from ${targetDesc}?\n\n` +
      `• Target Node(s): ${nodeTargetName}\n` +
      `• The key(s) will be completely removed from active rotation in n8n Cloud.\n` +
      `• MongoDB Atlas backup will be updated.`
    );
    if (!confirmed) return;

    setRemoving(true);
    setLogs(prev => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] 🗑️ Initiating ${providerLabel} key removal pipeline...`,
      `[${new Date().toLocaleTimeString()}] Target: ${targetDesc}`,
      `[${new Date().toLocaleTimeString()}] Target Node(s): ${nodeTargetName}`,
      `[${new Date().toLocaleTimeString()}] Keys to remove: ${cleanKeys.length} key(s)`,
      `[${new Date().toLocaleTimeString()}] Connecting to n8n Cloud MCP Server at ${activeHost}...`
    ]);

    try {
      let res;
      if (managerCategory === 'video') {
        res = await adminService.removeVideoKeys(targetWorkflow, cleanKeys, videoProvider);
      } else if (managerCategory === 'llm') {
        res = await adminService.removeLlmKeys(targetWorkflow, cleanKeys, llmTarget);
      } else if (managerCategory === 'voice') {
        res = await adminService.removeJ2vKeys(targetWorkflow, cleanKeys);
      } else if (managerCategory === 'cloudconvert') {
        res = await adminService.removeCloudConvertKeys(targetWorkflow, cleanKeys);
      } else if (managerCategory === 'zvid') {
        res = await adminService.removeZvidKeys(targetWorkflow, cleanKeys);
      }

      if (res.success && Array.isArray(res.results)) {
        const newLogs = [];
        res.results.forEach(r => {
          if (r.success) {
            if (r.nodeDetails && r.nodeDetails.length > 0) {
              r.nodeDetails.forEach(nd => {
                newLogs.push(`[${new Date().toLocaleTimeString()}] ✅ ${r.name}: ${nd.nodeName} -> Removed ${nd.removedCount} key(s). Remaining: ${nd.remainingCount} active keys.`);
              });
            } else {
              newLogs.push(`[${new Date().toLocaleTimeString()}] ✅ ${r.name} (${r.workflowId}): Removed ${r.removedCount} key(s). Remaining: ${r.remainingKeyCount} keys across ${r.nodesUpdated} node(s).`);
            }
          } else {
            newLogs.push(`[${new Date().toLocaleTimeString()}] ❌ ${r.name} (${r.workflowId}): Failed - ${r.error}`);
          }
        });
        newLogs.push(`[${new Date().toLocaleTimeString()}] 💾 Master key pool safely synchronized with MongoDB Atlas.`);
        newLogs.push(`[${new Date().toLocaleTimeString()}] 🎉 Cloud key removal complete!`);
        setLogs(prev => [...prev, ...newLogs]);
        setToastMsg(`✅ Removed ${cleanKeys.length} ${providerLabel} key(s) successfully!`);
        if (sourceLabel === 'bulk') {
          setRemoveKeysInput('');
        }
        setBalanceResults(prev => prev.filter(item => !cleanKeys.includes(item.key)));
        fetchWorkflows(true);
      } else {
        setLogs(prev => [
          ...prev,
          `[${new Date().toLocaleTimeString()}] ⚠️ Removal failed: ${res.error || 'Unknown error'}`
        ]);
        setToastMsg(`⚠️ Error: ${res.error || 'Failed to remove keys'}`);
      }
    } catch (err) {
      setLogs(prev => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] ⚠️ Network exception: ${err.message}`
      ]);
      setToastMsg(`⚠️ Error: ${err.message}`);
    } finally {
      setRemoving(false);
      setTimeout(() => setToastMsg(''), 6000);
    }
  };

  // 4. Auto-Detect Workflow IDs from active n8n instance
  const handleAutoDetectIds = async () => {
    const confirmed = window.confirm(
      `Scan active n8n instance (${activeHost}) via MCP and auto-detect all ${workflows.length || 14} flagship workflow IDs?\n\n` +
      `Use this whenever you migrate to a new 14-day free trial n8n account to automatically re-wire workflow IDs without editing code.`
    );
    if (!confirmed) return;

    setDetectingIds(true);
    setToastMsg('🔍 Scanning active n8n cloud workflows via MCP...');
    try {
      const res = await adminService.autoDetectWorkflowIds();
      if (res.success && res.detectedWorkflows) {
        setToastMsg(`🎉 Auto-detected all ${workflows.length || 14} flagship workflows! MongoDB configuration updated.`);
        fetchWorkflows(true);
      } else {
        setToastMsg(`⚠️ Detection notice: ${res.error || 'Could not find all matching workflows'}`);
      }
    } catch (err) {
      setToastMsg(`⚠️ Error: ${err.message}`);
    } finally {
      setDetectingIds(false);
      setTimeout(() => setToastMsg(''), 6000);
    }
  };

  const handleCopyKey = (key) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(key);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    }
  };

  return (
    <div className="admin-view-container" style={{ gap: '22px' }}>
      
      {/* 1. Sleek Modern Header */}
      <div className="admin-view-header" style={{
        padding: '20px 24px',
        borderRadius: '16px',
        background: 'var(--admin-bg-surface)',
        border: '1px solid var(--admin-border-glass)',
        boxShadow: 'var(--admin-card-shadow)',
        backdropFilter: 'blur(20px)',
        alignItems: 'center'
      }}>
        <div style={{ flex: 1, minWidth: '280px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
            <h1 className="admin-view-title" style={{ margin: 0, fontSize: '22px', fontWeight: 800 }}>
              Workflow Cloud Manager
            </h1>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '2px 10px',
              borderRadius: '9999px',
              fontSize: '11px',
              fontWeight: 700,
              background: 'rgba(16, 185, 129, 0.12)',
              color: '#10b981',
              border: '1px solid rgba(16, 185, 129, 0.25)'
            }}>
              <span style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: '#10b981',
                boxShadow: '0 0 8px #10b981'
              }} />
              MCP Active
            </span>
          </div>
          <p className="admin-view-desc" style={{ fontSize: '12.5px', margin: 0 }}>
            Unified real-time cloud operations on <code style={{
              background: 'var(--admin-bg-elevated)',
              padding: '2px 6px',
              borderRadius: '6px',
              color: 'var(--admin-accent-cyan)',
              fontFamily: 'var(--admin-font-mono)'
            }}>{activeHost.replace('https://', '')}</code>
          </p>
        </div>

        {/* Global Action Controls */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Universal Publish All */}
          <button
            type="button"
            onClick={() => handleUniversalPublish(true)}
            disabled={!!universalToggling || syncingCloud}
            className="admin-btn"
            style={{
              padding: '8px 14px',
              fontSize: '12px',
              fontWeight: 700,
              borderRadius: '9px',
              background: 'rgba(16, 185, 129, 0.12)',
              color: '#10b981',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: universalToggling ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease'
            }}
            title={`Publish (Activate) all ${flagshipWorkflows.length || 12} production workflows in n8n Cloud simultaneously`}
          >
            <span>{universalToggling === 'publish' ? '⏳' : '▶️'}</span>
            {universalToggling === 'publish' ? 'Publishing All...' : `Publish All (${flagshipWorkflows.length || 12})`}
          </button>

          {/* Universal Unpublish All */}
          <button
            type="button"
            onClick={() => handleUniversalPublish(false)}
            disabled={!!universalToggling || syncingCloud}
            className="admin-btn"
            style={{
              padding: '8px 14px',
              fontSize: '12px',
              fontWeight: 700,
              borderRadius: '9px',
              background: 'rgba(239, 68, 68, 0.12)',
              color: '#ef4444',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: universalToggling ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease'
            }}
            title={`Unpublish (Draft mode) all ${flagshipWorkflows.length || 12} production workflows in n8n Cloud simultaneously`}
          >
            <span>{universalToggling === 'unpublish' ? '⏳' : '⏸️'}</span>
            {universalToggling === 'unpublish' ? 'Unpublishing All...' : `Unpublish All (${flagshipWorkflows.length || 12})`}
          </button>

          <button
            type="button"
            onClick={handleAutoDetectIds}
            disabled={detectingIds}
            className="admin-btn admin-btn-secondary"
            style={{
              padding: '8px 14px',
              fontSize: '12px',
              fontWeight: 600,
              borderRadius: '9px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
            title="Auto-detect workflow IDs on active n8n instance (useful after 14-day trial migrations)"
          >
            <span>🔍</span> {detectingIds ? 'Scanning...' : 'Auto-Detect IDs'}
          </button>

          <button
            type="button"
            onClick={() => fetchWorkflows(true)}
            disabled={syncingCloud || loading}
            className="admin-btn admin-btn-secondary"
            style={{
              padding: '8px 14px',
              fontSize: '12px',
              fontWeight: 600,
              borderRadius: '9px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span style={{ display: 'inline-block', transform: syncingCloud ? 'rotate(360deg)' : 'none', transition: 'transform 0.5s ease' }}>🔄</span>
            {syncingCloud ? 'Syncing...' : 'Sync Cloud'}
          </button>

          {selectedWf && (
            <a
              href={selectedWf.n8nUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="admin-btn"
              style={{
                padding: '8px 14px',
                fontSize: '12px',
                fontWeight: 700,
                borderRadius: '9px',
                background: 'linear-gradient(135deg, var(--admin-accent-cyan) 0%, var(--admin-accent-blue) 100%)',
                color: '#fff',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 4px 14px rgba(6, 182, 212, 0.25)'
              }}
            >
              <span>↗</span> Open n8n Cloud
            </a>
          )}
        </div>
      </div>

      {/* Toast Alert Banner */}
      {toastMsg && (
        <div style={{
          padding: '12px 18px',
          borderRadius: '12px',
          background: toastMsg.includes('⚠️') ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.12)',
          border: toastMsg.includes('⚠️') ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(16, 185, 129, 0.3)',
          color: toastMsg.includes('⚠️') ? '#ef4444' : '#10b981',
          fontSize: '13px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.1)'
        }}>
          {toastMsg}
        </div>
      )}

      {/* 2. Sleek KPI Metrics Overview Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
        {/* KPI 1: Live Pipelines */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Live Pipelines
            </span>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#10b981',
              boxShadow: '0 0 10px #10b981'
            }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '24px', fontWeight: 900, color: 'var(--admin-text-main)' }}>
              {liveCount} / {flagshipWorkflows.length}
            </span>
            <span style={{ fontSize: '12px', color: '#10b981', fontWeight: 600 }}>
              Active in Cloud
            </span>
          </div>
        </div>

        {/* KPI 2: Primary Kie.ai Keys */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Primary Video Keys
            </span>
            <span style={{ fontSize: '14px' }}>⚡</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '24px', fontWeight: 900, color: 'var(--admin-accent-cyan)' }}>
              {totalPrimaryKeys}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 500 }}>
              Kie.ai 1080p keys
            </span>
          </div>
        </div>

        {/* KPI 3: Backup Video Keys */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Backup Video Keys
            </span>
            <span style={{ fontSize: '14px' }}>🛡️</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '24px', fontWeight: 900, color: 'var(--admin-accent-purple)' }}>
              {totalBackupKeys}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 500 }}>
              Failover pool keys
            </span>
          </div>
        </div>

        {/* KPI 4: Primary LLM Keys */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Primary LLM Keys
            </span>
            <span style={{ fontSize: '14px' }}>🧠</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '24px', fontWeight: 900, color: '#10b981' }}>
              {totalPrimaryLlmKeys}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 500 }}>
              Gemini & Analyzer
            </span>
          </div>
        </div>

        {/* KPI 5: Backup LLM Keys */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Backup LLM Keys
            </span>
            <span style={{ fontSize: '14px' }}>🛡️</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '24px', fontWeight: 900, color: '#f59e0b' }}>
              {totalBackupLlmKeys}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 500 }}>
              Failover & Strategy
            </span>
          </div>
        </div>

        {/* KPI 6: Voiceover Keys (json2video) */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Voiceover Keys
            </span>
            <span style={{ fontSize: '14px' }}>🎙️</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '24px', fontWeight: 900, color: '#ec4899' }}>
              {totalJ2vKeys}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 500 }}>
              json2video pool
            </span>
          </div>
        </div>

        {/* KPI 7: CloudConvert Tokens */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Audio Bridge
            </span>
            <span style={{ fontSize: '14px' }}>🔄</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '24px', fontWeight: 900, color: '#3b82f6' }}>
              {totalCloudConvertKeys}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 500 }}>
              CloudConvert JWTs
            </span>
          </div>
        </div>

        {/* KPI 8: Zvid Render Keys */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Render Engine
            </span>
            <span style={{ fontSize: '14px' }}>⚡</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '24px', fontWeight: 900, color: '#f43f5e' }}>
              {totalZvidKeys}
            </span>
            <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 500 }}>
              Zvid 75s keys
            </span>
          </div>
        </div>

        {/* KPI 9: Cloud Host */}
        <div className="admin-kpi-card" style={{ padding: '16px 18px', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--admin-text-sub)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Active Cloud Host
            </span>
            <span style={{ fontSize: '14px' }}>☁️</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{
              fontFamily: 'var(--admin-font-mono)',
              fontSize: '13px',
              fontWeight: 800,
              color: 'var(--admin-text-main)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              {activeHost.replace('https://', '').split('.')[0]}
            </span>
            <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
              .app.n8n.cloud
            </span>
          </div>
        </div>
      </div>

      {/* 3. Flagship Production Pipelines (12 Interactive Cards) */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)', letterSpacing: '-0.01em' }}>
              Production Pipelines
            </h2>
            <span style={{
              fontSize: '11px',
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: '6px',
              background: 'var(--admin-bg-elevated)',
              color: 'var(--admin-text-sub)'
            }}>
              {flagshipWorkflows.length || 12} Automated Workflows
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => handleUniversalPublish(true)}
              disabled={!!universalToggling || syncingCloud}
              className="admin-btn"
              style={{
                padding: '6px 12px',
                fontSize: '11.5px',
                fontWeight: 700,
                borderRadius: '8px',
                background: 'rgba(16, 185, 129, 0.12)',
                color: '#10b981',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                cursor: universalToggling ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease'
              }}
              title={`Publish all ${flagshipWorkflows.length || 12} production workflows in n8n Cloud simultaneously`}
            >
              <span>{universalToggling === 'publish' ? '⏳' : '▶️'}</span>
              {universalToggling === 'publish' ? 'Publishing All...' : `Publish All (${flagshipWorkflows.length || 12})`}
            </button>

            <button
              type="button"
              onClick={toggleExpandAll}
              className="admin-btn"
              style={{
                padding: '6px 12px',
                fontSize: '11.5px',
                fontWeight: 700,
                borderRadius: '8px',
                background: 'rgba(6, 182, 212, 0.12)',
                color: 'var(--admin-accent-cyan, #06b6d4)',
                border: '1px solid rgba(6, 182, 212, 0.35)',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Expand or collapse all template cards"
            >
              <span>{flagshipWorkflows.every(w => expandedWfIds[w.id]) ? '▲' : '▼'}</span>
              {flagshipWorkflows.every(w => expandedWfIds[w.id]) ? 'Collapse All' : 'Expand All'}
            </button>

            <button
              type="button"
              onClick={() => handleUniversalPublish(false)}
              disabled={!!universalToggling || syncingCloud}
              className="admin-btn"
              style={{
                padding: '6px 12px',
                fontSize: '11.5px',
                fontWeight: 700,
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#ef4444',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                cursor: universalToggling ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease'
              }}
              title={`Unpublish (Draft mode) all ${flagshipWorkflows.length || 12} production workflows in n8n Cloud simultaneously`}
            >
              <span>{universalToggling === 'unpublish' ? '⏳' : '⏸️'}</span>
              {universalToggling === 'unpublish' ? 'Unpublishing All...' : `Unpublish All (${flagshipWorkflows.length || 12})`}
            </button>
          </div>
        </div>

        <div className="admin-grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          {flagshipWorkflows.map((wf) => {
            const isSelected = selectedWf?.id === wf.id;
            const isExpanded = !!expandedWfIds[wf.id];
            const isToggling = !!togglingPublish[wf.id];
            const isPublished = wf.published !== false && wf.status === 'ACTIVE';
            const totalActiveKeys = (wf.kieKeysCount || 0) + (wf.backupKeysCount || 0) + (wf.primaryLlmCount || 0) + (wf.backupLlmCount || 0);

            return (
              <div
                key={wf.id}
                className="admin-card"
                style={{
                  cursor: 'pointer',
                  padding: '18px 20px',
                  borderRadius: '16px',
                  borderColor: isSelected ? 'var(--admin-accent-cyan)' : (isExpanded ? 'rgba(6, 182, 212, 0.45)' : 'var(--admin-border-glass)'),
                  background: isSelected ? 'var(--admin-card-hover)' : 'var(--admin-bg-surface)',
                  boxShadow: isSelected ? '0 0 24px rgba(6, 182, 212, 0.18)' : 'var(--admin-card-shadow)',
                  transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column'
                }}
                onClick={() => {
                  toggleWfExpand(wf.id);
                  handleSelectWorkflow(wf);
                  setTargetWorkflow(wf.id);
                }}
              >
                {/* ── Top Badge Row ── */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{
                    fontSize: '10.5px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    background: 'var(--admin-bg-elevated)',
                    color: 'var(--admin-text-sub)',
                    border: '1px solid var(--admin-border-glass)'
                  }}>
                    {wf.category || 'Automated Pipeline'}
                  </span>

                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '3px 9px',
                    borderRadius: '9999px',
                    fontSize: '11px',
                    fontWeight: 700,
                    background: isPublished ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                    color: isPublished ? '#10b981' : '#f59e0b',
                    border: isPublished ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(245, 158, 11, 0.25)'
                  }}>
                    <span style={{
                      width: '5px',
                      height: '5px',
                      borderRadius: '50%',
                      background: isPublished ? '#10b981' : '#f59e0b',
                      boxShadow: isPublished ? '0 0 6px #10b981' : 'none'
                    }} />
                    {isPublished ? 'ACTIVE' : 'DRAFT'}
                  </span>
                </div>

                {/* ── Workflow Title ── */}
                <h3 style={{
                  fontSize: '14.5px',
                  fontWeight: 800,
                  margin: '4px 0 10px 0',
                  color: isSelected ? 'var(--admin-accent-cyan)' : 'var(--admin-text-main)',
                  lineHeight: '1.35'
                }}>
                  {wf.name}
                </h3>

                {/* ── Dropdown Toggle Bar (Always Visible - Indicates Expand/Collapse) ── */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '7px 11px',
                    borderRadius: '8px',
                    background: isExpanded ? 'rgba(6, 182, 212, 0.10)' : 'var(--admin-bg-elevated)',
                    border: '1px solid',
                    borderColor: isExpanded ? 'rgba(6, 182, 212, 0.35)' : 'var(--admin-border-glass)',
                    color: isExpanded ? 'var(--admin-accent-cyan)' : 'var(--admin-text-sub)',
                    transition: 'all 0.15s ease',
                    marginTop: isExpanded ? '0' : 'auto'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px' }}>
                    <span style={{ fontWeight: 600 }}>⚡ {wf.nodesCount} Nodes</span>
                    <span style={{ opacity: 0.5 }}>•</span>
                    <span style={{ fontWeight: 600 }}>🔑 {totalActiveKeys} Keys</span>
                  </div>

                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '11.5px',
                    fontWeight: 700
                  }}>
                    <span>{isExpanded ? 'Hide Details' : 'Show Details'}</span>
                    <span style={{
                      display: 'inline-block',
                      fontSize: '9px',
                      transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                    }}>▼</span>
                  </div>
                </div>

                {/* ── Expanded Content (Smoothly Revealed on Click) ── */}
                {isExpanded && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      marginTop: '12px',
                      paddingTop: '12px',
                      borderTop: '1px solid var(--admin-border-glass)'
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Metadata details */}
                    <div style={{
                      fontSize: '11.5px',
                      color: 'var(--admin-text-sub)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      background: 'var(--admin-bg-elevated)',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--admin-border-glass)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Workflow ID:</span>
                        <code style={{ fontFamily: 'var(--admin-font-mono)', color: 'var(--admin-text-main)', fontWeight: 600 }}>{wf.id}</code>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Trigger:</span>
                        <span style={{ fontFamily: 'var(--admin-font-mono)', fontSize: '11px', color: 'var(--admin-accent-cyan)' }}>
                          {wf.webhook ? (wf.webhook.split('/webhook')[1] || wf.webhook) : 'Webhook'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Node Count:</span>
                        <span style={{ fontWeight: 600, color: 'var(--admin-text-main)' }}>{wf.nodesCount} Nodes</span>
                      </div>
                    </div>

                    {/* Key Pool Counters */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <div style={{
                        flex: 1,
                        padding: '6px 10px',
                        borderRadius: '8px',
                        background: 'rgba(6, 182, 212, 0.08)',
                        border: '1px solid rgba(6, 182, 212, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Kie.ai:</span>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--admin-accent-cyan)' }}>
                          {wf.kieKeysCount ?? '?'}
                        </span>
                      </div>

                      <div style={{
                        flex: 1,
                        padding: '6px 10px',
                        borderRadius: '8px',
                        background: 'rgba(139, 92, 246, 0.08)',
                        border: '1px solid rgba(139, 92, 246, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Backup:</span>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--admin-accent-purple)' }}>
                          {wf.backupKeysCount ?? '?'}
                        </span>
                      </div>
                    </div>

                    {/* LLM Key Counters Row */}
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <div style={{
                        flex: 1,
                        padding: '6px 10px',
                        borderRadius: '8px',
                        background: 'rgba(16, 185, 129, 0.08)',
                        border: '1px solid rgba(16, 185, 129, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Primary LLM:</span>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#10b981' }}>
                          {wf.primaryLlmCount ?? '?'}
                        </span>
                      </div>

                      <div style={{
                        flex: 1,
                        padding: '6px 10px',
                        borderRadius: '8px',
                        background: 'rgba(245, 158, 11, 0.08)',
                        border: '1px solid rgba(245, 158, 11, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>Backup LLM:</span>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: '#f59e0b' }}>
                          {wf.backupLlmCount ?? '?'}
                        </span>
                      </div>
                    </div>

                    {/* Downstream Engine Key Counters Row */}
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <div style={{
                        flex: 1,
                        padding: '5px 8px',
                        borderRadius: '7px',
                        background: 'rgba(236, 72, 153, 0.08)',
                        border: '1px solid rgba(236, 72, 153, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ fontSize: '10px', color: 'var(--admin-text-sub)' }}>Voice:</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#ec4899' }}>
                          {wf.j2vKeysCount ?? '?'}
                        </span>
                      </div>

                      <div style={{
                        flex: 1,
                        padding: '5px 8px',
                        borderRadius: '7px',
                        background: 'rgba(59, 130, 246, 0.08)',
                        border: '1px solid rgba(59, 130, 246, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ fontSize: '10px', color: 'var(--admin-text-sub)' }}>CloudConv:</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#3b82f6' }}>
                          {wf.cloudConvertCount ?? '?'}
                        </span>
                      </div>

                      <div style={{
                        flex: 1,
                        padding: '5px 8px',
                        borderRadius: '7px',
                        background: 'rgba(244, 63, 94, 0.08)',
                        border: '1px solid rgba(244, 63, 94, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ fontSize: '10px', color: 'var(--admin-text-sub)' }}>Zvid:</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, color: '#f43f5e' }}>
                          {wf.zvidCount ?? '?'}
                        </span>
                      </div>
                    </div>

                    {/* Bottom Card Actions */}
                    <div style={{
                      display: 'flex',
                      gap: '8px',
                      marginTop: '6px',
                      paddingTop: '10px',
                      borderTop: '1px solid var(--admin-border-glass)'
                    }}>
                      <a
                        href={wf.n8nUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          flex: 1,
                          textAlign: 'center',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          background: 'transparent',
                          border: '1px solid var(--admin-border-glass)',
                          color: 'var(--admin-text-main)',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          textDecoration: 'none',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        ↗ Cloud View
                      </a>

                      <button
                        type="button"
                        onClick={(e) => handleTogglePublish(e, wf)}
                        disabled={isToggling}
                        style={{
                          flex: 1,
                          padding: '7px 10px',
                          borderRadius: '8px',
                          border: isPublished ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(16, 185, 129, 0.3)',
                          background: isPublished ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                          color: isPublished ? '#ef4444' : '#10b981',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {isToggling ? 'Syncing...' : (isPublished ? '⏸️ Unpublish' : '▶️ Publish')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Interactive Provider & Downstream Engine Dispatcher & Key Vault (Unified Glass Card) */}
      <div className="admin-card" style={{
        padding: '24px',
        borderRadius: '16px',
        borderColor: `${providerAccent}40`,
        background: `linear-gradient(180deg, ${providerAccent}08 0%, var(--admin-bg-surface) 100%)`,
        boxShadow: '0 12px 36px rgba(0, 0, 0, 0.25)'
      }}>
        
        {/* Master Category Selector (Video Providers, LLM Brains, Voiceover, Audio Normalizer, Render Engine) */}
        <div style={{
          display: 'flex',
          gap: '8px',
          padding: '6px',
          background: 'var(--admin-bg-elevated)',
          borderRadius: '12px',
          border: '1px solid var(--admin-border-glass)',
          marginBottom: '20px',
          flexWrap: 'wrap'
        }}>
          {/* 1. Video Providers */}
          <button
            type="button"
            onClick={() => {
              setManagerCategory('video');
              setKeySearchTerm('');
            }}
            style={{
              flex: '1 1 180px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: isVideo ? '1px solid rgba(6, 182, 212, 0.45)' : '1px solid transparent',
              background: isVideo
                ? 'linear-gradient(135deg, rgba(6, 182, 212, 0.18) 0%, rgba(59, 130, 246, 0.18) 100%)'
                : 'transparent',
              color: isVideo ? 'var(--admin-text-main)' : 'var(--admin-text-sub)',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ fontSize: '15px' }}>🎬</span>
            <span>Video Providers</span>
            <span style={{
              fontSize: '10.5px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: isVideo ? 'rgba(6, 182, 212, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              color: isVideo ? 'var(--admin-accent-cyan)' : 'var(--admin-text-sub)'
            }}>
              {totalPrimaryKeys + totalBackupKeys}
            </span>
          </button>

          {/* 2. LLM Brains */}
          <button
            type="button"
            onClick={() => {
              setManagerCategory('llm');
              setKeySearchTerm('');
            }}
            style={{
              flex: '1 1 180px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: isLlm ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid transparent',
              background: isLlm
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.18) 0%, rgba(245, 158, 11, 0.18) 100%)'
                : 'transparent',
              color: isLlm ? 'var(--admin-text-main)' : 'var(--admin-text-sub)',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ fontSize: '15px' }}>🧠</span>
            <span>LLM Brains</span>
            <span style={{
              fontSize: '10.5px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: isLlm ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              color: isLlm ? '#10b981' : 'var(--admin-text-sub)'
            }}>
              {totalPrimaryLlmKeys + totalBackupLlmKeys}
            </span>
          </button>

          {/* 3. Voiceover Engine */}
          <button
            type="button"
            onClick={() => {
              setManagerCategory('voice');
              setKeySearchTerm('');
            }}
            style={{
              flex: '1 1 180px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: isVoice ? '1px solid rgba(236, 72, 153, 0.45)' : '1px solid transparent',
              background: isVoice
                ? 'linear-gradient(135deg, rgba(236, 72, 153, 0.2) 0%, rgba(219, 39, 119, 0.15) 100%)'
                : 'transparent',
              color: isVoice ? 'var(--admin-text-main)' : 'var(--admin-text-sub)',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ fontSize: '15px' }}>🎙️</span>
            <span>Voiceover (j2v)</span>
            <span style={{
              fontSize: '10.5px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: isVoice ? 'rgba(236, 72, 153, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              color: isVoice ? '#ec4899' : 'var(--admin-text-sub)'
            }}>
              {totalJ2vKeys}
            </span>
          </button>

          {/* 4. Audio Normalizer (CloudConvert) */}
          <button
            type="button"
            onClick={() => {
              setManagerCategory('cloudconvert');
              setKeySearchTerm('');
            }}
            style={{
              flex: '1 1 180px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: isCloudConvert ? '1px solid rgba(59, 130, 246, 0.45)' : '1px solid transparent',
              background: isCloudConvert
                ? 'linear-gradient(135deg, rgba(59, 130, 246, 0.2) 0%, rgba(37, 99, 235, 0.15) 100%)'
                : 'transparent',
              color: isCloudConvert ? 'var(--admin-text-main)' : 'var(--admin-text-sub)',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ fontSize: '15px' }}>🔄</span>
            <span>Audio (CloudConvert)</span>
            <span style={{
              fontSize: '10.5px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: isCloudConvert ? 'rgba(59, 130, 246, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              color: isCloudConvert ? '#3b82f6' : 'var(--admin-text-sub)'
            }}>
              {totalCloudConvertKeys}
            </span>
          </button>

          {/* 5. Render Engine (Zvid) */}
          <button
            type="button"
            onClick={() => {
              setManagerCategory('zvid');
              setKeySearchTerm('');
            }}
            style={{
              flex: '1 1 180px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: isZvid ? '1px solid rgba(244, 63, 94, 0.45)' : '1px solid transparent',
              background: isZvid
                ? 'linear-gradient(135deg, rgba(244, 63, 94, 0.2) 0%, rgba(225, 29, 72, 0.15) 100%)'
                : 'transparent',
              color: isZvid ? 'var(--admin-text-main)' : 'var(--admin-text-sub)',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ fontSize: '15px' }}>⚡</span>
            <span>Render (Zvid 75s)</span>
            <span style={{
              fontSize: '10.5px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: isZvid ? 'rgba(244, 63, 94, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              color: isZvid ? '#f43f5e' : 'var(--admin-text-sub)'
            }}>
              {totalZvidKeys}
            </span>
          </button>

          {/* 6. Universal Error & Recovery Center */}
          <button
            type="button"
            onClick={() => {
              setManagerCategory('error_recovery');
              fetchErrorSettings();
              fetchFailedExecutions();
              fetchProtectedWorkflows();
            }}
            style={{
              flex: '1 1 200px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: isErrorRecovery ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid transparent',
              background: isErrorRecovery
                ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.22) 0%, rgba(245, 158, 11, 0.18) 100%)'
                : 'transparent',
              color: isErrorRecovery ? 'var(--admin-text-main)' : 'var(--admin-text-sub)',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ fontSize: '15px' }}>🛡️</span>
            <span>Error & Recovery</span>
            <span style={{
              fontSize: '10.5px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: isErrorRecovery ? 'rgba(239, 68, 68, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              color: isErrorRecovery ? '#ef4444' : 'var(--admin-text-sub)'
            }}>
              Active Shield
            </span>
          </button>

          {/* Category Tab: API Keys Balance & Multi-Workflow Health Manager */}
          <button
            type="button"
            onClick={() => {
              setManagerCategory('balance_checker');
              setKeySearchTerm('');
              if (balanceResults.length === 0) {
                fetchKeysBalance('all', 'all');
              }
            }}
            style={{
              flex: '1 1 200px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: isBalanceChecker ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid transparent',
              background: isBalanceChecker
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(6, 182, 212, 0.18) 100%)'
                : 'transparent',
              color: isBalanceChecker ? 'var(--admin-text-main)' : 'var(--admin-text-sub)',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ fontSize: '15px' }}>💳</span>
            <span>API Balances & Deletion</span>
            <span style={{
              fontSize: '10.5px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: isBalanceChecker ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              color: isBalanceChecker ? '#10b981' : 'var(--admin-text-sub)'
            }}>
              Live Health
            </span>
          </button>

          {/* Category Tab: Provider Failover & Key Killswitch */}
          <button
            type="button"
            onClick={() => {
              setManagerCategory('failover_controls');
              setFailoverSearchTerm('');
              if (failoverAllKeys.length === 0) {
                fetchFailoverStatus('all', 'all');
              }
            }}
            style={{
              flex: '1 1 200px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: isFailoverControls ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid transparent',
              background: isFailoverControls
                ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.22) 0%, rgba(245, 158, 11, 0.18) 100%)'
                : 'transparent',
              color: isFailoverControls ? 'var(--admin-text-main)' : 'var(--admin-text-sub)',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <span style={{ fontSize: '15px' }}>🔌</span>
            <span>Failover & Killswitch</span>
            <span style={{
              fontSize: '10.5px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: isFailoverControls ? 'rgba(239, 68, 68, 0.25)' : 'rgba(255, 255, 255, 0.06)',
              color: isFailoverControls ? '#ef4444' : 'var(--admin-text-sub)'
            }}>
              Overrides
            </span>
          </button>
        </div>

        {/* Dispatcher Sub-Header & Controls */}
        {isVideo && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            paddingBottom: '16px',
            borderBottom: '1px solid var(--admin-border-glass)'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>{isBackup ? '🛡️' : '⚡'}</span>
                <h2 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                  {isBackup ? 'Backup Video Provider Dispatcher' : 'Primary Video Provider Dispatcher (Kie.ai)'}
                </h2>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                Directly synchronize API rotation keys into <code>{nodeTargetName}</code> across all 5 scenes.
              </p>
            </div>

            {/* Video Provider Pill Switcher */}
            <div style={{
              display: 'flex',
              gap: '4px',
              padding: '4px',
              background: 'var(--admin-bg-elevated)',
              borderRadius: '12px',
              border: '1px solid var(--admin-border-glass)'
            }}>
              <button
                type="button"
                onClick={() => {
                  setVideoProvider('primary');
                  setKeySearchTerm('');
                }}
                style={{
                  padding: '7px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: !isBackup ? 'rgba(6, 182, 212, 0.2)' : 'transparent',
                  color: !isBackup ? 'var(--admin-accent-cyan)' : 'var(--admin-text-sub)',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>⚡</span> Primary (Kie.ai 1080p)
              </button>

              <button
                type="button"
                onClick={() => {
                  setVideoProvider('backup');
                  setKeySearchTerm('');
                }}
                style={{
                  padding: '7px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: isBackup ? 'rgba(139, 92, 246, 0.22)' : 'transparent',
                  color: isBackup ? 'var(--admin-accent-purple)' : 'var(--admin-text-sub)',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>🛡️</span> Backup Video (Failover)
              </button>
            </div>
          </div>
        )}

        {isLlm && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            paddingBottom: '16px',
            borderBottom: '1px solid var(--admin-border-glass)'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>
                  {llmTarget.includes('primary') ? '⚡' : '🛡️'}
                </span>
                <h2 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                  LLM Engine Master Dispatcher
                </h2>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  background: (llmTarget.includes('primary') ? '#10b981' : '#f59e0b') + '22',
                  color: llmTarget.includes('primary') ? '#10b981' : '#f59e0b',
                  border: `1px solid ${llmTarget.includes('primary') ? '#10b981' : '#f59e0b'}44`
                }}>
                  {providerLabel}
                </span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                Target: <code>{nodeTargetName}</code>
              </p>
            </div>

            {/* Direct Batch 1-Click Selectors */}
            <div style={{
              display: 'flex',
              gap: '6px',
              padding: '4px',
              background: 'var(--admin-bg-elevated)',
              borderRadius: '12px',
              border: '1px solid var(--admin-border-glass)'
            }}>
              <button
                type="button"
                onClick={() => {
                  setLlmTarget('all_primary');
                  setKeySearchTerm('');
                }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: llmTarget === 'all_primary' ? 'rgba(16, 185, 129, 0.22)' : 'transparent',
                  color: llmTarget === 'all_primary' ? '#10b981' : 'var(--admin-text-sub)',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
                title="Direct Batch: Sync all Primary LLM nodes at once across workflows"
              >
                <span>⚡</span> All Primary LLM Nodes
              </button>

              <button
                type="button"
                onClick={() => {
                  setLlmTarget('all_backup');
                  setKeySearchTerm('');
                }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: llmTarget === 'all_backup' ? 'rgba(245, 158, 11, 0.22)' : 'transparent',
                  color: llmTarget === 'all_backup' ? '#f59e0b' : 'var(--admin-text-sub)',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
                title="Direct Batch: Sync all Backup LLM nodes at once across workflows"
              >
                <span>🛡️</span> All Backup LLM Nodes
              </button>
            </div>
          </div>
        )}

        {isVoice && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            paddingBottom: '16px',
            borderBottom: '1px solid var(--admin-border-glass)'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>🎙️</span>
                <h2 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                  Voiceover & Narration Engine Dispatcher
                </h2>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  background: 'rgba(236, 72, 153, 0.15)',
                  color: '#ec4899',
                  border: '1px solid rgba(236, 72, 153, 0.35)'
                }}>
                  json2video + elevenlabs-v4
                </span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                Directly synchronize API tokens into <code>{nodeTargetName}</code> across all workflows.
              </p>
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '10px',
              background: 'rgba(236, 72, 153, 0.08)',
              border: '1px solid rgba(236, 72, 153, 0.25)',
              fontSize: '12px',
              fontWeight: 700,
              color: '#ec4899'
            }}>
              <span>🎙️</span> {totalJ2vKeys} Active Audio Voice Keys
            </div>
          </div>
        )}

        {isCloudConvert && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            paddingBottom: '16px',
            borderBottom: '1px solid var(--admin-border-glass)'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>🔄</span>
                <h2 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                  CloudConvert Audio Normalizer Dispatcher
                </h2>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  background: 'rgba(59, 130, 246, 0.15)',
                  color: '#3b82f6',
                  border: '1px solid rgba(59, 130, 246, 0.35)'
                }}>
                  Audio Ducking & MP3 Mastering
                </span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                Synchronize CloudConvert API bearer tokens in <code>{nodeTargetName}</code> for high-res audio encoding.
              </p>
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '10px',
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              fontSize: '12px',
              fontWeight: 700,
              color: '#3b82f6'
            }}>
              <span>🔄</span> {totalCloudConvertKeys} CloudConvert Tokens Active
            </div>
          </div>
        )}

        {isZvid && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '14px',
            paddingBottom: '16px',
            borderBottom: '1px solid var(--admin-border-glass)'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '18px' }}>⚡</span>
                <h2 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                  Zvid 75-Second Video Render Dispatcher
                </h2>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '9999px',
                  background: 'rgba(244, 63, 94, 0.15)',
                  color: '#f43f5e',
                  border: '1px solid rgba(244, 63, 94, 0.35)'
                }}>
                  5-Scene Video Stitching Engine
                </span>
              </div>
              <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                Synchronize multi-scene video stitcher render tokens into <code>{nodeTargetName}</code>.
              </p>
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '10px',
              background: 'rgba(244, 63, 94, 0.08)',
              border: '1px solid rgba(244, 63, 94, 0.25)',
              fontSize: '12px',
              fontWeight: 700,
              color: '#f43f5e'
            }}>
              <span>⚡</span> {totalZvidKeys} Zvid Render Keys Active
            </div>
          </div>
        )}

        {isErrorRecovery && (
          <div style={{ marginTop: '10px' }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
              paddingBottom: '16px',
              borderBottom: '1px solid var(--admin-border-glass)',
              marginBottom: '20px'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '18px' }}>🛡️</span>
                  <h2 style={{ fontSize: '17px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                    Universal Error Detection & User Recovery Center
                  </h2>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    background: 'rgba(239, 68, 68, 0.15)',
                    color: '#ef4444',
                    border: '1px solid rgba(239, 68, 68, 0.35)'
                  }}>
                    Anti-Scam & Credit Shield Active
                  </span>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                  Live execution health probe, automatic credit refunding on failed runs, and user 5-minute cooldown timer governance.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => {
                    fetchErrorSettings();
                    fetchFailedExecutions();
                    fetchProtectedWorkflows();
                    setToastMsg('🔄 Telemetry, protected workflows & failure logs refreshed!');
                  }}
                  disabled={loadingFailures || loadingErrorSettings}
                  className="admin-btn"
                  style={{
                    padding: '6px 12px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    borderRadius: '8px',
                    background: 'var(--admin-bg-elevated)',
                    border: '1px solid var(--admin-border-glass)',
                    color: 'var(--admin-text-main)',
                    cursor: 'pointer'
                  }}
                >
                  {loadingFailures ? 'Refreshing...' : '🔄 Refresh Failures'}
                </button>
              </div>
            </div>

            {/* Two-Column Grid: Left Policy Settings | Right Live Failed Executions */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
              
              {/* Column 1: Policy Governance & Settings */}
              <div style={{
                background: 'var(--admin-bg-elevated)',
                borderRadius: '14px',
                border: '1px solid var(--admin-border-glass)',
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--admin-border-glass)', paddingBottom: '10px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
                    ⚙️ Auto-Recovery & Shield Policies
                  </span>
                  <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 600 }}>Active in Real-Time</span>
                </div>

                {/* Toggle 1: Master Error Detection */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                      Universal Error Detection Engine
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                      Detect unhandled node errors across all {flagshipWorkflows.length || 12} workflows
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={errorSettings.enabled !== false}
                    onChange={(e) => setErrorSettings({ ...errorSettings, enabled: e.target.checked })}
                    style={{ width: '18px', height: '18px', accentColor: '#ef4444', cursor: 'pointer' }}
                  />
                </div>

                {/* Toggle 2: Direct n8n Status Probe */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                      Direct n8n Execution Status Probe
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                      Active REST query checking running/error execution state
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={errorSettings.directN8nStatusCheck !== false}
                    onChange={(e) => setErrorSettings({ ...errorSettings, directN8nStatusCheck: e.target.checked })}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--admin-accent-cyan)', cursor: 'pointer' }}
                  />
                </div>

                {/* Toggle 3: Auto-Refund Credits */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                      Auto-Refund Daily Credits on Failure
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                      Failed jobs never count against daily 24h quota
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={errorSettings.autoRefundCredits !== false}
                    onChange={(e) => setErrorSettings({ ...errorSettings, autoRefundCredits: e.target.checked })}
                    style={{ width: '18px', height: '18px', accentColor: '#10b981', cursor: 'pointer' }}
                  />
                </div>

                {/* Slider 1: Retry Cooldown (Minutes) */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                      User Retry Cooldown Timer
                    </span>
                    <span style={{
                      fontSize: '11.5px', fontWeight: 800, color: 'var(--admin-accent-cyan)',
                      background: 'rgba(6, 182, 212, 0.12)', padding: '2px 8px', borderRadius: '6px'
                    }}>
                      {errorSettings.retryCooldownMinutes || 5} Minutes
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="30"
                    step="1"
                    value={errorSettings.retryCooldownMinutes || 5}
                    onChange={(e) => setErrorSettings({ ...errorSettings, retryCooldownMinutes: parseInt(e.target.value) || 5 })}
                    style={{ width: '100%', accentColor: 'var(--admin-accent-cyan)', cursor: 'pointer' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--admin-text-sub)' }}>
                    <span>1 min (Rapid)</span>
                    <span>5 mins (Default)</span>
                    <span>30 mins (Max)</span>
                  </div>
                </div>

                {/* Slider 2: Stall Timeout Guard */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                      Execution Stall Timeout Threshold
                    </span>
                    <span style={{
                      fontSize: '11.5px', fontWeight: 800, color: '#f59e0b',
                      background: 'rgba(245, 158, 11, 0.12)', padding: '2px 8px', borderRadius: '6px'
                    }}>
                      {errorSettings.stallTimeoutMinutes || 120} Minutes
                    </span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="240"
                    step="5"
                    value={errorSettings.stallTimeoutMinutes || 120}
                    onChange={(e) => setErrorSettings({ ...errorSettings, stallTimeoutMinutes: parseInt(e.target.value, 10) || 120 })}
                    style={{ width: '100%', accentColor: '#f59e0b', cursor: 'pointer' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--admin-text-sub)' }}>
                    <span>5 mins</span>
                    <span>120 mins (2h Recommended)</span>
                    <span>240 mins (4h)</span>
                  </div>
                </div>

                {/* Friendly User Error Message */}
                <div>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', display: 'block', marginBottom: '6px' }}>
                    Friendly End-User Message:
                  </span>
                  <textarea
                    rows={3}
                    value={errorSettings.friendlyErrorMessage || ''}
                    onChange={(e) => setErrorSettings({ ...errorSettings, friendlyErrorMessage: e.target.value })}
                    style={{
                      width: '100%',
                      background: 'var(--admin-bg-surface)',
                      border: '1px solid var(--admin-border-glass)',
                      borderRadius: '8px',
                      padding: '8px 10px',
                      color: 'var(--admin-text-main)',
                      fontSize: '11.5px',
                      lineHeight: '1.5',
                      resize: 'vertical'
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSaveErrorSettings}
                  disabled={savingErrorSettings}
                  style={{
                    padding: '10px 16px',
                    borderRadius: '9px',
                    background: 'linear-gradient(135deg, #ef4444 0%, #f59e0b 100%)',
                    border: 'none',
                    color: '#ffffff',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: savingErrorSettings ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 16px rgba(239, 68, 68, 0.35)'
                  }}
                >
                  {savingErrorSettings ? 'Saving Policies...' : '💾 Save Recovery Configuration'}
                </button>
              </div>

              {/* Column 2: Live Failed Executions Monitor */}
              <div style={{
                background: 'var(--admin-bg-elevated)',
                borderRadius: '14px',
                border: '1px solid var(--admin-border-glass)',
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--admin-border-glass)', paddingBottom: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
                      🚨 Recent Failed Executions
                    </span>
                    <span style={{
                      fontSize: '10.5px', fontWeight: 700, padding: '2px 7px', borderRadius: '9999px',
                      background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444'
                    }}>
                      {failedExecutions.length} Recorded
                    </span>
                  </div>
                </div>

                {loadingFailures ? (
                  <div style={{ padding: '36px', textAlign: 'center', color: 'var(--admin-text-sub)', fontSize: '12px' }}>
                    Loading failed execution records...
                  </div>
                ) : failedExecutions.length === 0 ? (
                  <div style={{ padding: '36px 16px', textAlign: 'center', background: 'var(--admin-bg-surface)', borderRadius: '10px', border: '1px dashed var(--admin-border-glass)' }}>
                    <span style={{ fontSize: '24px', display: 'block', marginBottom: '8px' }}>✨</span>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#10b981' }}>All Executions Operational</span>
                    <p style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                      No failed or stalled runs found in the system log.
                    </p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '420px', overflowY: 'auto' }}>
                    {failedExecutions.map((item, idx) => {
                      const isRetrying = retryingThreadId === item.threadId;
                      const isRefunding = refundingUser === (item.userEmail || item.userId);
                      const timeStr = item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Unknown';

                      return (
                        <div
                          key={item._id || item.threadId || idx}
                          style={{
                            padding: '12px 14px',
                            borderRadius: '10px',
                            background: 'var(--admin-bg-surface)',
                            border: '1px solid var(--admin-border-glass)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                              {item.templateTitle || item.templateId || 'Video Pipeline'}
                            </span>
                            <span style={{
                              fontSize: '10.5px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px',
                              background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444'
                            }}>
                              {item.threadStatus || item.status || 'FAILED'}
                            </span>
                          </div>

                          <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', display: 'flex', justifyContent: 'space-between' }}>
                            <span>User: <strong style={{ color: 'var(--admin-text-main)' }}>{item.userEmail || item.userId || 'Anonymous'}</strong></span>
                            <span>{timeStr}</span>
                          </div>

                          {(item.detailedError || item.errorMessage) && (
                            <div style={{
                              fontSize: '11px', color: '#f87171', background: 'rgba(239, 68, 68, 0.08)',
                              padding: '6px 8px', borderRadius: '6px', fontFamily: 'var(--admin-font-mono)'
                            }}>
                              {item.failedNode ? `[${item.failedNode}] ` : ''}{item.detailedError || item.errorMessage}
                            </div>
                          )}

                          {/* Admin Action Buttons */}
                          <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                            <button
                              type="button"
                              onClick={() => handleAdminForceRetry(item.threadId)}
                              disabled={isRetrying}
                              style={{
                                flex: 1, padding: '5px 8px', borderRadius: '6px',
                                background: 'rgba(6, 182, 212, 0.12)', border: '1px solid rgba(6, 182, 212, 0.3)',
                                color: 'var(--admin-accent-cyan)', fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                              }}
                            >
                              {isRetrying ? 'Resetting...' : '🔄 Force Retry for User'}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleAdminRefundQuota(item.userId, item.userEmail)}
                              disabled={isRefunding}
                              style={{
                                flex: 1, padding: '5px 8px', borderRadius: '6px',
                                background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)',
                                color: '#10b981', fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                              }}
                            >
                              {isRefunding ? 'Refunding...' : '💰 Refund Quota'}
                            </button>

                            {item.executionId && (
                              <a
                                href={`${activeHost}/workflow/${item.workflowId || 'DWEGE7Ms5zWKu84G'}/executions/${item.executionId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  padding: '5px 8px', borderRadius: '6px',
                                  background: 'transparent', border: '1px solid var(--admin-border-glass)',
                                  color: 'var(--admin-text-sub)', fontSize: '11px', fontWeight: 600,
                                  textDecoration: 'none', display: 'flex', alignItems: 'center'
                                }}
                              >
                                ↗ n8n
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Full-Width Section: Workflows Under Active Error Shield Protection */}
              <div style={{
                gridColumn: '1 / -1',
                marginTop: '10px',
                background: 'var(--admin-bg-elevated)',
                borderRadius: '14px',
                border: '1px solid var(--admin-border-glass)',
                padding: '20px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--admin-border-glass)', paddingBottom: '14px', marginBottom: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>🛡️</span>
                      <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                        Workflows Under Active Error Shield Protection
                      </h3>
                      <span style={{
                        fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px',
                        background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)'
                      }}>
                        {protectedWorkflows.filter(w => w.isProtected).length} Protected
                      </span>
                    </div>
                    <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                      Workflows linked to <code>{errorWorkflowId}</code> automatically push execution failures to BangAI, preserve user credits, and start the 5-minute retry cooldown.
                    </p>
                  </div>

                  {/* Refresh Button */}
                  <button
                    type="button"
                    onClick={() => {
                      fetchProtectedWorkflows();
                      setToastMsg('🔄 Protection list refreshed!');
                    }}
                    disabled={loadingProtectedWorkflows}
                    className="admin-btn"
                    style={{
                      padding: '6px 12px', fontSize: '11.5px', fontWeight: 700, borderRadius: '8px',
                      background: 'var(--admin-bg-surface)', border: '1px solid var(--admin-border-glass)',
                      color: 'var(--admin-text-main)', cursor: 'pointer'
                    }}
                  >
                    {loadingProtectedWorkflows ? 'Refreshing...' : '🔄 Refresh Workflows'}
                  </button>
                </div>

                {/* 1-Click Protect Custom / New Workflow Bar */}
                <form
                  onSubmit={handleAddCustomWorkflow}
                  style={{
                    display: 'flex',
                    gap: '10px',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'var(--admin-bg-surface)',
                    border: '1px dashed var(--admin-border-glass)',
                    marginBottom: '16px'
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                    ➕ Protect New / Future Workflow:
                  </span>
                  <input
                    type="text"
                    value={customWfIdInput}
                    onChange={(e) => setCustomWfIdInput(e.target.value)}
                    placeholder="Enter n8n Workflow ID (e.g. DWEGE7Ms5zWKu84G or custom template ID)..."
                    className="admin-input"
                    style={{ flex: '1 1 300px', fontSize: '12px', fontFamily: 'var(--admin-font-mono)' }}
                  />
                  <button
                    type="submit"
                    disabled={!customWfIdInput.trim() || protectingWfId === customWfIdInput.trim()}
                    className="admin-btn"
                    style={{
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '8px',
                      fontWeight: 700, fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap'
                    }}
                  >
                    {protectingWfId === customWfIdInput.trim() ? 'Attaching Shield...' : '🛡️ Attach Universal Error Shield'}
                  </button>
                </form>

                {/* Search Bar for Workflows */}
                <div style={{ marginBottom: '14px' }}>
                  <input
                    type="text"
                    value={workflowSearchTerm}
                    onChange={(e) => setWorkflowSearchTerm(e.target.value)}
                    placeholder="Search workflows by name or ID..."
                    className="admin-input"
                    style={{ width: '100%', fontSize: '12px' }}
                  />
                </div>

                {/* Protected Workflows Table / List */}
                {loadingProtectedWorkflows ? (
                  <div style={{ padding: '30px', textAlign: 'center', color: 'var(--admin-text-sub)', fontSize: '12px' }}>
                    Loading workflows from n8n Cloud...
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '380px', overflowY: 'auto' }}>
                    {protectedWorkflows
                      .filter(w => {
                        if (!workflowSearchTerm.trim()) return true;
                        const term = workflowSearchTerm.toLowerCase();
                        return (w.name || '').toLowerCase().includes(term) || (w.id || '').toLowerCase().includes(term);
                      })
                      .sort((a, b) => (b.isProtected ? 1 : 0) - (a.isProtected ? 1 : 0))
                      .map((w) => {
                        const isWorking = protectingWfId === w.id;
                        return (
                          <div
                            key={w.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 14px',
                              borderRadius: '9px',
                              background: w.isProtected ? 'rgba(16, 185, 129, 0.04)' : 'var(--admin-bg-surface)',
                              border: w.isProtected ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid var(--admin-border-glass)',
                              flexWrap: 'wrap',
                              gap: '10px'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 320px' }}>
                              <span style={{ fontSize: '16px' }}>{w.isProtected ? '🛡️' : '⚪'}</span>
                              <div>
                                <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                                  {w.name}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', display: 'flex', gap: '8px', alignItems: 'center' }}>
                                  <code>{w.id}</code>
                                  {w.active ? (
                                    <span style={{ color: '#10b981', fontWeight: 600 }}>● Active</span>
                                  ) : (
                                    <span style={{ color: 'var(--admin-text-sub)' }}>○ Inactive</span>
                                  )}
                                  {w.isProtected && (
                                    <span style={{ color: '#10b981', fontWeight: 600 }}>Linked to {errorWorkflowId}</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() => handleToggleProtection(w.id, w.isProtected, w.name)}
                                disabled={isWorking}
                                className="admin-btn"
                                style={{
                                  padding: '5px 12px',
                                  borderRadius: '6px',
                                  fontSize: '11.5px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  border: w.isProtected ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(16, 185, 129, 0.3)',
                                  background: w.isProtected ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.15)',
                                  color: w.isProtected ? '#ef4444' : '#10b981'
                                }}
                              >
                                {isWorking
                                  ? (w.isProtected ? 'Detaching...' : 'Attaching...')
                                  : (w.isProtected ? '🔓 Detach Shield' : '🛡️ Attach Shield')}
                              </button>

                              <a
                                href={`${activeHost}/workflow/${w.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  padding: '5px 8px',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  color: 'var(--admin-text-sub)',
                                  textDecoration: 'none',
                                  border: '1px solid var(--admin-border-glass)',
                                  background: 'transparent'
                                }}
                              >
                                ↗ Open n8n
                              </a>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {/* ========================================================== */}
        {/* [NEW CATEGORY] API KEYS BALANCE & HEALTH MANAGEMENT CENTER */}
        {/* ========================================================== */}
        {isBalanceChecker && (
          <div style={{ marginTop: '10px' }}>
            {/* Header & Subtitle */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
              paddingBottom: '16px',
              borderBottom: '1px solid var(--admin-border-glass)',
              marginBottom: '18px'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '20px' }}>💳</span>
                  <h2 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                    Universal API Keys Balance & Multi-Workflow Health Manager
                  </h2>
                  <span style={{
                    fontSize: '11px',
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#10b981',
                    fontWeight: 800,
                    border: '1px solid rgba(16, 185, 129, 0.3)'
                  }}>
                    Live Probing Active
                  </span>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '4px 0 0 0' }}>
                  Query real-time credits, token quotas, and financial balances across all 7 services. Purge zero-credit or dead keys from all workflows simultaneously.
                </p>
              </div>

              {/* Top Action Buttons */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => fetchKeysBalance(balanceService, balanceWorkflow)}
                  disabled={checkingBalances}
                  className="admin-btn admin-btn-primary"
                  style={{
                    padding: '8px 16px',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <span style={{ display: 'inline-block', transform: checkingBalances ? 'rotate(360deg)' : 'none', transition: 'transform 0.8s linear' }}>
                    {checkingBalances ? '⏳' : '🔄'}
                  </span>
                  <span>{checkingBalances ? 'Inspecting Balances...' : 'Check All Balances'}</span>
                </button>
              </div>
            </div>

            {/* Filter & Target Controls Bar */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              background: 'var(--admin-bg-elevated)',
              padding: '12px 16px',
              borderRadius: '12px',
              border: '1px solid var(--admin-border-glass)',
              marginBottom: '16px'
            }}>
              {/* Service Selector */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                  Service Engine:
                </span>
                <select
                  value={balanceService}
                  onChange={(e) => {
                    const nextSvc = e.target.value;
                    setBalanceService(nextSvc);
                    fetchKeysBalance(nextSvc, balanceWorkflow);
                  }}
                  className="admin-input"
                  style={{ minWidth: '220px', padding: '6px 10px', fontSize: '12px', fontWeight: 600 }}
                >
                  <option value="all">🌐 All Services (Universal)</option>
                  <option value="kie">⚡ Kie.ai Primary Video (1080p Veo)</option>
                  <option value="youbot">🛡️ You.bot Backup Video (Grok Imagine)</option>
                  <option value="xkiro">🧠 xKiro AI Primary LLM (Mistral Large)</option>
                  <option value="rapidapi">🤖 RapidAPI Backup LLM</option>
                  <option value="j2v">🎙️ json2video Voiceover Engine</option>
                  <option value="cloudconvert">🔄 CloudConvert Audio Bridge</option>
                  <option value="zvid">🎬 Zvid.io Cloud Render Engine</option>
                </select>
              </div>

              {/* Target Workflow Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                  Target Workflow:
                </span>
                <select
                  value={balanceWorkflow}
                  onChange={(e) => {
                    const nextWf = e.target.value;
                    setBalanceWorkflow(nextWf);
                    fetchKeysBalance(balanceService, nextWf);
                  }}
                  className="admin-input"
                  style={{ minWidth: '220px', padding: '6px 10px', fontSize: '12px', fontWeight: 600 }}
                >
                  <option value="all">🌐 ALL {flagshipWorkflows.length || 12} Flagship Workflows (Universal)</option>
                  {flagshipWorkflows.map(wf => (
                    <option key={wf.id} value={wf.id}>
                      {wf.name.length > 40 ? wf.name.slice(0, 37) + '...' : wf.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Credit Category Filter Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                  Credit Filter:
                </span>
                <select
                  value={balanceCreditFilter}
                  onChange={(e) => setBalanceCreditFilter(e.target.value)}
                  className="admin-input"
                  style={{ minWidth: '185px', padding: '6px 10px', fontSize: '12px', fontWeight: 600 }}
                >
                  <option value="all">🌐 All Credit Balances</option>
                  <option value="gte80">💎 80+ Credits (≥ 80)</option>
                  <option value="gte40">⚡ 40+ Credits (≥ 40)</option>
                  <option value="between40_80">⚡ 40 to 79 Credits</option>
                  <option value="lt40">🟡 Under 40 Credits (&lt; 40)</option>
                  <option value="zero">🔴 0 Credits (Exhausted)</option>
                </select>
              </div>

              {/* Sort By Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                  Sort By:
                </span>
                <select
                  value={balanceSortBy}
                  onChange={(e) => setBalanceSortBy(e.target.value)}
                  className="admin-input"
                  style={{ minWidth: '195px', padding: '6px 10px', fontSize: '12px', fontWeight: 600 }}
                >
                  <option value="default">Default Order</option>
                  <option value="credits_desc">💎 Credits: High ➔ Low (80+ first)</option>
                  <option value="credits_asc">Credits: Low ➔ High</option>
                  <option value="status">Health Status (Active first)</option>
                  <option value="service">Service Provider</option>
                </select>
              </div>

              {/* Search Keys Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '180px', maxWidth: '300px' }}>
                <input
                  type="text"
                  placeholder="Filter key, service, or workflow..."
                  value={balanceSearchTerm}
                  onChange={(e) => setBalanceSearchTerm(e.target.value)}
                  className="admin-input"
                  style={{ width: '100%', padding: '6px 10px', fontSize: '12px' }}
                />
              </div>
            </div>

            {/* Metrics Counter Cards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '10px',
              marginBottom: '16px'
            }}>
              <div
                onClick={() => { setBalanceStatusFilter('all'); setBalanceCreditFilter('all'); }}
                style={{
                  background: balanceStatusFilter === 'all' && balanceCreditFilter === 'all' ? 'rgba(255, 255, 255, 0.08)' : 'var(--admin-bg-elevated)',
                  border: balanceStatusFilter === 'all' && balanceCreditFilter === 'all' ? '1px solid var(--admin-accent-cyan)' : '1px solid var(--admin-border-glass)',
                  padding: '12px',
                  borderRadius: '10px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Click to reset filters and view all verified keys"
              >
                <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', fontWeight: 600 }}>Total Verified</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: 'var(--admin-text-main)', marginTop: '2px' }}>
                  {balanceSummary?.totalChecked || balanceResults.length}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)', marginTop: '2px' }}>All Providers</div>
              </div>

              {/* 80+ Credits Category Card */}
              <div
                onClick={() => setBalanceStatusFilter(balanceStatusFilter === 'gte80' ? 'all' : 'gte80')}
                style={{
                  background: balanceStatusFilter === 'gte80' ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.08)',
                  border: balanceStatusFilter === 'gte80' ? '2px solid #10b981' : '1px solid rgba(16, 185, 129, 0.28)',
                  padding: '12px',
                  borderRadius: '10px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Click to filter keys with 80+ credits"
              >
                <div style={{ fontSize: '11px', color: '#10b981', fontWeight: 800 }}>💎 80+ Credits</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#10b981', marginTop: '2px' }}>
                  {balanceSummary?.gte80Count ?? creditStats.gte80}
                </div>
                <div style={{ fontSize: '10px', color: '#10b981', marginTop: '2px', fontWeight: 600 }}>High Quota</div>
              </div>

              {/* 40+ Credits Category Card */}
              <div
                onClick={() => setBalanceStatusFilter(balanceStatusFilter === 'gte40' ? 'all' : 'gte40')}
                style={{
                  background: balanceStatusFilter === 'gte40' ? 'rgba(6, 182, 212, 0.22)' : 'rgba(6, 182, 212, 0.08)',
                  border: balanceStatusFilter === 'gte40' ? '2px solid #06b6d4' : '1px solid rgba(6, 182, 212, 0.28)',
                  padding: '12px',
                  borderRadius: '10px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Click to filter keys with 40+ credits"
              >
                <div style={{ fontSize: '11px', color: '#06b6d4', fontWeight: 800 }}>⚡ 40+ Credits</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#06b6d4', marginTop: '2px' }}>
                  {balanceSummary?.gte40Count ?? creditStats.gte40}
                </div>
                <div style={{ fontSize: '10px', color: '#06b6d4', marginTop: '2px', fontWeight: 600 }}>Funded (≥40)</div>
              </div>

              <div
                onClick={() => setBalanceStatusFilter(balanceStatusFilter === 'active' ? 'all' : 'active')}
                style={{
                  background: balanceStatusFilter === 'active' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(16, 185, 129, 0.08)',
                  border: balanceStatusFilter === 'active' ? '2px solid #10b981' : '1px solid rgba(16, 185, 129, 0.25)',
                  padding: '12px',
                  borderRadius: '10px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Click to filter active & funded keys"
              >
                <div style={{ fontSize: '11px', color: '#10b981', fontWeight: 700 }}>Active & Funded</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#10b981', marginTop: '2px' }}>
                  {balanceSummary?.activeCount || balanceResults.filter(r => r.status === 'active').length}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)', marginTop: '2px' }}>Operational</div>
              </div>

              <div
                onClick={() => setBalanceStatusFilter(balanceStatusFilter === 'low' ? 'all' : 'low')}
                style={{
                  background: balanceStatusFilter === 'low' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(245, 158, 11, 0.08)',
                  border: balanceStatusFilter === 'low' ? '2px solid #f59e0b' : '1px solid rgba(245, 158, 11, 0.25)',
                  padding: '12px',
                  borderRadius: '10px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Click to filter low quota keys"
              >
                <div style={{ fontSize: '11px', color: '#f59e0b', fontWeight: 700 }}>Low Quota</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#f59e0b', marginTop: '2px' }}>
                  {balanceSummary?.lowCount || balanceResults.filter(r => r.status === 'low').length}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)', marginTop: '2px' }}>&lt; 5 Credits</div>
              </div>

              <div
                onClick={() => setBalanceStatusFilter(balanceStatusFilter === 'exhausted' ? 'all' : 'exhausted')}
                style={{
                  background: balanceStatusFilter === 'exhausted' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(239, 68, 68, 0.08)',
                  border: balanceStatusFilter === 'exhausted' ? '2px solid #ef4444' : '1px solid rgba(239, 68, 68, 0.25)',
                  padding: '12px',
                  borderRadius: '10px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Click to filter 0-credit keys"
              >
                <div style={{ fontSize: '11px', color: '#ef4444', fontWeight: 700 }}>Exhausted (0)</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#ef4444', marginTop: '2px' }}>
                  {balanceSummary?.exhaustedCount || balanceResults.filter(r => r.status === 'exhausted').length}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)', marginTop: '2px' }}>0 Credits</div>
              </div>

              <div
                onClick={() => setBalanceStatusFilter(balanceStatusFilter === 'invalid' ? 'all' : 'invalid')}
                style={{
                  background: balanceStatusFilter === 'invalid' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(168, 85, 247, 0.08)',
                  border: balanceStatusFilter === 'invalid' ? '2px solid #a855f7' : '1px solid rgba(168, 85, 247, 0.25)',
                  padding: '12px',
                  borderRadius: '10px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Click to filter invalid / expired keys"
              >
                <div style={{ fontSize: '11px', color: '#a855f7', fontWeight: 700 }}>Invalid / Expired</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#a855f7', marginTop: '2px' }}>
                  {balanceSummary?.invalidCount || balanceResults.filter(r => r.status === 'invalid').length}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--admin-text-sub)', marginTop: '2px' }}>Revoked</div>
              </div>
            </div>

            {/* Bulk Deletion & Status Filter Bar */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '12px'
            }}>
              {/* Status & Credit Category Filter Buttons */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  { id: 'all', label: 'All Keys', count: balanceResults.length },
                  { id: 'gte80', label: '💎 80+ Credits', count: balanceSummary?.gte80Count ?? creditStats.gte80, color: '#10b981' },
                  { id: 'gte40', label: '⚡ 40+ Credits', count: balanceSummary?.gte40Count ?? creditStats.gte40, color: '#06b6d4' },
                  { id: 'active', label: '🟢 Active', count: balanceSummary?.activeCount || balanceResults.filter(r => r.status === 'active').length },
                  { id: 'low', label: '🟡 Low', count: balanceSummary?.lowCount || balanceResults.filter(r => r.status === 'low').length },
                  { id: 'exhausted', label: '🔴 Exhausted', count: balanceSummary?.exhaustedCount || balanceResults.filter(r => r.status === 'exhausted').length },
                  { id: 'invalid', label: '⛔ Invalid', count: balanceSummary?.invalidCount || balanceResults.filter(r => r.status === 'invalid').length }
                ].map(tab => {
                  const isSelected = balanceStatusFilter === tab.id;
                  const btnColor = tab.color || 'var(--admin-accent-cyan)';
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBalanceStatusFilter(tab.id)}
                      style={{
                        padding: '4px 10px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        borderRadius: '6px',
                        cursor: 'pointer',
                        border: isSelected ? `1px solid ${btnColor}` : '1px solid var(--admin-border-glass)',
                        background: isSelected ? (tab.color ? `${btnColor}25` : 'rgba(6, 182, 212, 0.2)') : 'var(--admin-bg-elevated)',
                        color: isSelected ? btnColor : 'var(--admin-text-sub)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== undefined && (
                        <span style={{
                          fontSize: '10px',
                          padding: '1px 5px',
                          borderRadius: '9999px',
                          background: isSelected ? (tab.color ? `${btnColor}35` : 'rgba(6, 182, 212, 0.3)') : 'rgba(255, 255, 255, 0.08)',
                          color: isSelected ? '#fff' : 'var(--admin-text-sub)',
                          fontWeight: 800
                        }}>
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Bulk Action Buttons */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {selectedKeysToDelete.size > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteExhausted(Array.from(selectedKeysToDelete), balanceService, balanceWorkflow)}
                    disabled={deletingExhausted}
                    style={{
                      padding: '6px 14px',
                      fontSize: '12px',
                      fontWeight: 800,
                      borderRadius: '8px',
                      border: '1px solid rgba(239, 68, 68, 0.5)',
                      background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.85) 0%, rgba(185, 28, 28, 0.95) 100%)',
                      color: '#fff',
                      cursor: 'pointer'
                    }}
                  >
                    🗑️ Delete Selected ({selectedKeysToDelete.size} Keys)
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const zeroKeys = balanceResults.filter(r => r.status === 'exhausted').map(r => r.key);
                    handleDeleteExhausted(zeroKeys, balanceService, balanceWorkflow);
                  }}
                  disabled={deletingExhausted || balanceResults.filter(r => r.status === 'exhausted').length === 0}
                  style={{
                    padding: '6px 14px',
                    fontSize: '12px',
                    fontWeight: 800,
                    borderRadius: '8px',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    background: 'rgba(239, 68, 68, 0.15)',
                    color: '#ef4444',
                    cursor: balanceResults.filter(r => r.status === 'exhausted').length === 0 ? 'not-allowed' : 'pointer',
                    opacity: balanceResults.filter(r => r.status === 'exhausted').length === 0 ? 0.5 : 1
                  }}
                >
                  ⚡ Purge All 0-Credit Keys ({balanceResults.filter(r => r.status === 'exhausted').length})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const deadKeys = balanceResults.filter(r => r.status === 'invalid').map(r => r.key);
                    handleDeleteExhausted(deadKeys, balanceService, balanceWorkflow);
                  }}
                  disabled={deletingExhausted || balanceResults.filter(r => r.status === 'invalid').length === 0}
                  style={{
                    padding: '6px 14px',
                    fontSize: '12px',
                    fontWeight: 800,
                    borderRadius: '8px',
                    border: '1px solid rgba(168, 85, 247, 0.35)',
                    background: 'rgba(168, 85, 247, 0.15)',
                    color: '#a855f7',
                    cursor: balanceResults.filter(r => r.status === 'invalid').length === 0 ? 'not-allowed' : 'pointer',
                    opacity: balanceResults.filter(r => r.status === 'invalid').length === 0 ? 0.5 : 1
                  }}
                >
                  ⛔ Purge All Invalid Keys ({balanceResults.filter(r => r.status === 'invalid').length})
                </button>
              </div>
            </div>

            {/* Live Balances Data Table */}
            <div style={{
              background: 'var(--admin-bg-elevated)',
              border: '1px solid var(--admin-border-glass)',
              borderRadius: '12px',
              overflow: 'hidden',
              marginBottom: '20px'
            }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{
                      background: 'rgba(255, 255, 255, 0.03)',
                      borderBottom: '1px solid var(--admin-border-glass)',
                      color: 'var(--admin-text-sub)',
                      fontSize: '11px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>
                      <th style={{ padding: '10px 14px', width: '38px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={filteredBalanceResults.length > 0 && selectedKeysToDelete.size === filteredBalanceResults.length}
                          onChange={() => selectAllFilteredKeys(filteredBalanceResults)}
                          style={{ cursor: 'pointer' }}
                        />
                      </th>
                      <th style={{ padding: '10px 14px' }}>API Key Identifier</th>
                      <th style={{ padding: '10px 14px' }}>Service Engine</th>
                      <th
                        style={{ padding: '10px 14px', cursor: 'pointer', userSelect: 'none' }}
                        onClick={() => setBalanceSortBy(prev => prev === 'credits_desc' ? 'credits_asc' : 'credits_desc')}
                        title="Click to sort by credits high/low"
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span>Current Balance / Quota</span>
                          <span style={{
                            fontSize: '11px',
                            color: balanceSortBy.startsWith('credits') ? 'var(--admin-accent-cyan)' : 'var(--admin-text-sub)',
                            fontWeight: 800
                          }}>
                            {balanceSortBy === 'credits_desc' ? '▼ (80+ first)' : (balanceSortBy === 'credits_asc' ? '▲ (Low first)' : '⇅')}
                          </span>
                        </div>
                      </th>
                      <th style={{ padding: '10px 14px' }}>Health Status</th>
                      <th style={{ padding: '10px 14px' }}>Active In Workflows</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {checkingBalances && (
                      <tr>
                        <td colSpan={7} style={{ padding: '36px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                          <div style={{ fontSize: '24px', marginBottom: '8px' }}>⏳</div>
                          <div style={{ fontWeight: 700 }}>Probing live API balances across providers...</div>
                          <div style={{ fontSize: '11.5px', marginTop: '4px' }}>Querying Kie.ai, You.bot, xKiro, Zvid, and CloudConvert</div>
                        </td>
                      </tr>
                    )}

                    {!checkingBalances && filteredBalanceResults.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: '36px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                          <div style={{ fontSize: '22px', marginBottom: '6px' }}>🔍</div>
                          <div style={{ fontWeight: 700 }}>No API keys found matching current filter.</div>
                          <div style={{ fontSize: '11.5px', marginTop: '4px' }}>
                            Click &ldquo;Check All Balances&rdquo; or select another service engine above.
                          </div>
                        </td>
                      </tr>
                    )}

                    {!checkingBalances && filteredBalanceResults.map((item, idx) => {
                      const isSelected = selectedKeysToDelete.has(item.key);
                      const creditVal = getNumericCredit(item);
                      const statusColor =
                        item.status === 'active' ? '#10b981' :
                        item.status === 'low' ? '#f59e0b' :
                        item.status === 'exhausted' ? '#ef4444' :
                        item.status === 'invalid' ? '#a855f7' : 'var(--admin-text-sub)';

                      const statusBg =
                        item.status === 'active' ? 'rgba(16, 185, 129, 0.12)' :
                        item.status === 'low' ? 'rgba(245, 158, 11, 0.12)' :
                        item.status === 'exhausted' ? 'rgba(239, 68, 68, 0.12)' :
                        item.status === 'invalid' ? 'rgba(168, 85, 247, 0.12)' : 'rgba(255, 255, 255, 0.05)';

                      return (
                        <tr
                          key={`${item.service}-${item.key}-${idx}`}
                          style={{
                            borderBottom: '1px solid var(--admin-border-glass)',
                            background: isSelected ? 'rgba(239, 68, 68, 0.05)' : 'transparent',
                            transition: 'background 0.15s ease'
                          }}
                        >
                          {/* Checkbox */}
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectKeyToDelete(item.key)}
                              style={{ cursor: 'pointer' }}
                            />
                          </td>

                          {/* Key & Copy */}
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <code style={{
                                fontFamily: 'var(--admin-font-mono)',
                                fontSize: '11.5px',
                                color: 'var(--admin-text-main)',
                                background: 'rgba(255, 255, 255, 0.05)',
                                padding: '2px 6px',
                                borderRadius: '4px'
                              }}>
                                {item.maskedKey}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(item.key);
                                  setCopiedKey(item.key);
                                  setTimeout(() => setCopiedKey(''), 2000);
                                }}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: copiedKey === item.key ? '#10b981' : 'var(--admin-text-sub)',
                                  fontSize: '11px',
                                  cursor: 'pointer',
                                  padding: '2px 4px'
                                }}
                                title="Copy full API key"
                              >
                                {copiedKey === item.key ? '✓' : '📋'}
                              </button>
                            </div>
                          </td>

                          {/* Service Label */}
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '6px',
                              background: 'rgba(255, 255, 255, 0.05)',
                              color: 'var(--admin-text-main)'
                            }}>
                              {item.serviceLabel}
                            </span>
                          </td>

                          {/* Real-time Balance */}
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{
                                fontSize: '13px',
                                fontWeight: 800,
                                color: item.status === 'exhausted' || item.status === 'invalid' ? '#ef4444' : (item.status === 'low' ? '#f59e0b' : '#10b981')
                              }}>
                                {item.balanceFormatted}
                              </span>
                              {creditVal >= 80 && (
                                <span style={{
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: '9999px',
                                  background: 'rgba(16, 185, 129, 0.18)',
                                  color: '#10b981',
                                  border: '1px solid rgba(16, 185, 129, 0.45)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}>
                                  💎 80+ Credits
                                </span>
                              )}
                              {creditVal >= 40 && creditVal < 80 && (
                                <span style={{
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  padding: '2px 7px',
                                  borderRadius: '9999px',
                                  background: 'rgba(6, 182, 212, 0.18)',
                                  color: '#06b6d4',
                                  border: '1px solid rgba(6, 182, 212, 0.45)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}>
                                  ⚡ 40+ Credits
                                </span>
                              )}
                              {creditVal > 0 && creditVal < 40 && (
                                <span style={{
                                  fontSize: '10px',
                                  fontWeight: 700,
                                  padding: '2px 6px',
                                  borderRadius: '9999px',
                                  background: 'rgba(245, 158, 11, 0.12)',
                                  color: '#f59e0b',
                                  border: '1px solid rgba(245, 158, 11, 0.3)'
                                }}>
                                  &lt; 40 Credits
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Status Tag */}
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: '9999px',
                              background: statusBg,
                              color: statusColor,
                              border: `1px solid ${statusColor}40`,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              textTransform: 'uppercase'
                            }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: statusColor }}></span>
                              {item.status}
                            </span>
                          </td>

                          {/* Active Workflows */}
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '300px' }}>
                              {(item.workflows || []).map((wfName, wIdx) => (
                                <span
                                  key={wIdx}
                                  style={{
                                    fontSize: '10.5px',
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    background: 'rgba(6, 182, 212, 0.08)',
                                    color: 'var(--admin-accent-cyan)',
                                    border: '1px solid rgba(6, 182, 212, 0.2)',
                                    whiteSpace: 'nowrap'
                                  }}
                                  title={wfName}
                                >
                                  {wfName.length > 22 ? wfName.slice(0, 20) + '...' : wfName}
                                </span>
                              ))}
                            </div>
                          </td>

                          {/* Actions */}
                          <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => setInspectModalData(item)}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  borderRadius: '6px',
                                  border: '1px solid var(--admin-border-glass)',
                                  background: 'var(--admin-bg-elevated)',
                                  color: 'var(--admin-text-main)',
                                  cursor: 'pointer'
                                }}
                                title="Inspect raw balance response"
                              >
                                🔍 Inspect
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteExhausted([item.key], item.service, balanceWorkflow)}
                                disabled={deletingExhausted}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  borderRadius: '6px',
                                  border: '1px solid rgba(239, 68, 68, 0.3)',
                                  background: 'rgba(239, 68, 68, 0.12)',
                                  color: '#ef4444',
                                  cursor: 'pointer'
                                }}
                                title="Purge key from workflows"
                              >
                                🗑️ Purge
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Raw Inspect Modal Dialog */}
            {inspectModalData && (
              <div style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: 'rgba(0, 0, 0, 0.75)',
                backdropFilter: 'blur(4px)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '20px'
              }}>
                <div style={{
                  background: 'var(--admin-bg-surface)',
                  border: '1px solid var(--admin-border-glass)',
                  borderRadius: '14px',
                  width: '100%',
                  maxWidth: '560px',
                  boxShadow: '0 20px 40px rgba(0, 0, 0, 0.6)',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    padding: '14px 18px',
                    borderBottom: '1px solid var(--admin-border-glass)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>🔍</span>
                      <h3 style={{ fontSize: '15px', fontWeight: 800, margin: 0, color: 'var(--admin-text-main)' }}>
                        API Key Balance Inspection
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectModalData(null)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--admin-text-sub)',
                        fontSize: '18px',
                        cursor: 'pointer'
                      }}
                    >
                      ✕
                    </button>
                  </div>

                  <div style={{ padding: '16px 18px', maxHeight: '420px', overflowY: 'auto' }}>
                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', fontWeight: 600 }}>Service Provider:</div>
                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--admin-text-main)' }}>
                        {inspectModalData.serviceLabel}
                      </div>
                    </div>

                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', fontWeight: 600 }}>Full API Key:</div>
                      <div style={{
                        background: 'rgba(255, 255, 255, 0.05)',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        fontFamily: 'var(--admin-font-mono)',
                        fontSize: '11.5px',
                        wordBreak: 'break-all',
                        marginTop: '3px'
                      }}>
                        {inspectModalData.key}
                      </div>
                    </div>

                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', fontWeight: 600 }}>Real-Time Balance & Quota:</div>
                      <div style={{ fontSize: '15px', fontWeight: 900, color: '#10b981', marginTop: '2px' }}>
                        {inspectModalData.balanceFormatted}
                      </div>
                    </div>

                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', fontWeight: 600 }}>Verification Details:</div>
                      <div style={{ fontSize: '12px', color: 'var(--admin-text-main)', marginTop: '2px' }}>
                        {inspectModalData.details || 'Verified via live HTTPS query'}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', fontWeight: 600 }}>Installed Workflows:</div>
                      <ul style={{ margin: '4px 0 0 0', paddingLeft: '18px', fontSize: '12px', color: 'var(--admin-accent-cyan)' }}>
                        {(inspectModalData.workflows || []).map((w, wIdx) => (
                          <li key={wIdx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div style={{
                    padding: '12px 18px',
                    borderTop: '1px solid var(--admin-border-glass)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <button
                      type="button"
                      onClick={() => {
                        handleDeleteExhausted([inspectModalData.key], inspectModalData.service, balanceWorkflow);
                        setInspectModalData(null);
                      }}
                      style={{
                        padding: '6px 14px',
                        fontSize: '12px',
                        fontWeight: 800,
                        borderRadius: '6px',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        background: 'rgba(239, 68, 68, 0.15)',
                        color: '#ef4444',
                        cursor: 'pointer'
                      }}
                    >
                      🗑️ Delete from Workflows
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectModalData(null)}
                      className="admin-btn admin-btn-secondary"
                      style={{ padding: '6px 14px', fontSize: '12px' }}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* NEW SECTION: UNIVERSAL PROVIDER FAILOVER & API KEY KILLSWITCH HUB         */}
        {/* ========================================================================= */}
        {isFailoverControls && (
          <div>
            {/* Failover Sub-Header & Explanation Banner */}
            <div style={{
              background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(245, 158, 11, 0.08) 100%)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: '12px',
              padding: '16px 20px',
              marginBottom: '16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '20px' }}>🔌</span>
                  <h2 style={{ fontSize: '17px', fontWeight: 900, margin: 0, color: 'var(--admin-text-main)' }}>
                    Universal Provider Failover & API Key Killswitch Hub
                  </h2>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    background: 'rgba(239, 68, 68, 0.25)',
                    color: '#ef4444',
                    border: '1px solid rgba(239, 68, 68, 0.4)'
                  }}>
                    Intentional Failover Controls
                  </span>
                </div>
                <p style={{ fontSize: '12px', color: 'var(--admin-text-sub)', margin: '6px 0 0 0', maxWidth: '850px', lineHeight: '1.5' }}>
                  Intentionally comment out or restore API keys directly inside workflow nodes. When all keys of a primary provider are commented out, the workflow intentionally fails on that step and seamlessly routes execution to the backup provider (e.g. Kie.ai 1080p Veo ➔ You.bot Grok Imagine, or xKiro Mistral ➔ RapidAPI gpt-4o-mini).
                </p>
                <div style={{ fontSize: '11px', color: '#10b981', marginTop: '6px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>⚡ Dynamic Node Scanner:</span>
                  <span style={{ color: 'var(--admin-text-sub)' }}>
                    Automatically detects key configuration arrays across all {flagshipWorkflows.length || 12} Flagship Workflows. Even if you swap or add a new service later, it will be automatically discovered and controlled here.
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => fetchFailoverStatus(failoverWorkflow, failoverService)}
                  disabled={loadingFailover || updatingFailover}
                  className="admin-btn admin-btn-secondary"
                  style={{ padding: '8px 16px', fontSize: '12px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <span style={{ display: 'inline-block', transform: loadingFailover ? 'rotate(360deg)' : 'none', transition: 'transform 0.8s linear' }}>
                    {loadingFailover ? '⏳' : '🔄'}
                  </span>
                  <span>{loadingFailover ? 'Scanning Nodes...' : 'Rescan Workflow Nodes'}</span>
                </button>
              </div>
            </div>

            {/* Filter & Target Controls Bar */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              background: 'var(--admin-bg-elevated)',
              padding: '12px 16px',
              borderRadius: '12px',
              border: '1px solid var(--admin-border-glass)',
              marginBottom: '16px'
            }}>
              {/* Target Workflow Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                  Target Workflow:
                </span>
                <select
                  value={failoverWorkflow}
                  onChange={(e) => {
                    const nextWf = e.target.value;
                    setFailoverWorkflow(nextWf);
                    fetchFailoverStatus(nextWf, failoverService);
                  }}
                  className="admin-input"
                  style={{ minWidth: '220px', padding: '6px 10px', fontSize: '12px', fontWeight: 600 }}
                >
                  <option value="all">🌐 ALL {flagshipWorkflows.length || 12} Flagship Workflows (Universal)</option>
                  {flagshipWorkflows.map(wf => (
                    <option key={wf.id} value={wf.id}>
                      {wf.name.length > 40 ? wf.name.slice(0, 37) + '...' : wf.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Service / Provider Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                  Provider Service:
                </span>
                <select
                  value={failoverService}
                  onChange={(e) => {
                    const nextSvc = e.target.value;
                    setFailoverService(nextSvc);
                    fetchFailoverStatus(failoverWorkflow, nextSvc);
                  }}
                  className="admin-input"
                  style={{ minWidth: '220px', padding: '6px 10px', fontSize: '12px', fontWeight: 600 }}
                >
                  <option value="all">🌐 All Provider Services</option>
                  <option value="kie">⚡ Primary Video (Kie.ai 1080p Veo)</option>
                  <option value="youbot">🛡️ Backup Video (You.bot Grok Imagine)</option>
                  <option value="xkiro">🧠 Primary LLM (xKiro Mistral Large)</option>
                  <option value="rapidapi">🤖 Backup LLM (RapidAPI gpt-4o-mini)</option>
                  <option value="j2v">🎙️ Voiceover Engine (json2video)</option>
                  <option value="cloudconvert">🔄 Audio Bridge (CloudConvert)</option>
                  <option value="zvid">🎬 Cloud Render (Zvid.io)</option>
                </select>
              </div>

              {/* Status Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                  Key Status:
                </span>
                <select
                  value={failoverStatusFilter}
                  onChange={(e) => setFailoverStatusFilter(e.target.value)}
                  className="admin-input"
                  style={{ minWidth: '160px', padding: '6px 10px', fontSize: '12px', fontWeight: 600 }}
                >
                  <option value="all">All States</option>
                  <option value="active">🟢 Active Keys Only</option>
                  <option value="commented">🔴 Commented Out (Failover Forced)</option>
                  <option value="partial">🟡 Partial Keys Only (Mixed)</option>
                </select>
              </div>

              {/* Search Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '180px', maxWidth: '300px' }}>
                <input
                  type="text"
                  placeholder="Filter key, service, or node..."
                  value={failoverSearchTerm}
                  onChange={(e) => setFailoverSearchTerm(e.target.value)}
                  className="admin-input"
                  style={{ width: '100%', padding: '6px 10px', fontSize: '12px' }}
                />
              </div>
            </div>

            {/* Provider Master Failover Cards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '12px',
              marginBottom: '16px'
            }}>
              {[
                { id: 'kie', name: 'Primary Video (Kie.ai)', icon: '⚡', role: 'Primary 1080p Video' },
                { id: 'youbot', name: 'Backup Video (You.bot)', icon: '🛡️', role: 'Failover Video Engine' },
                { id: 'xkiro', name: 'Primary LLM (xKiro)', icon: '🧠', role: 'Primary Script & Plot' },
                { id: 'rapidapi', name: 'Backup LLM (RapidAPI)', icon: '🤖', role: 'Failover LLM Engine' },
                { id: 'j2v', name: 'Voiceover (json2video)', icon: '🎙️', role: 'elevenlabs-v4 Narration' },
                { id: 'cloudconvert', name: 'Audio Bridge (CloudConvert)', icon: '🔄', role: 'Audio Levels & Mix' },
                { id: 'zvid', name: 'Cloud Render (Zvid.io)', icon: '🎬', role: 'Master Video Sticher' }
              ].map(prov => {
                const summary = failoverSummary[prov.id] || { activeKeys: 0, commentedKeys: 0, totalKeys: 0, status: 'EMPTY' };
                const isFailoverTriggered = summary.status === 'DISABLED';
                const isPartial = summary.status === 'PARTIAL';
                const isOperational = summary.status === 'ACTIVE';

                const statusColor = isFailoverTriggered ? '#ef4444' : (isPartial ? '#f59e0b' : (isOperational ? '#10b981' : 'var(--admin-text-sub)'));
                const statusBg = isFailoverTriggered ? 'rgba(239, 68, 68, 0.15)' : (isPartial ? 'rgba(245, 158, 11, 0.15)' : (isOperational ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 255, 255, 0.05)'));
                const statusLabel = isFailoverTriggered ? '🔴 FAILOVER FORCED (ALL COMMENTED)' : (isPartial ? '🟡 PARTIALLY COMMENTED' : (isOperational ? '🟢 ACTIVE & OPERATIONAL' : '⚪ NO KEYS'));

                return (
                  <div
                    key={prov.id}
                    style={{
                      background: 'var(--admin-bg-elevated)',
                      border: `1px solid ${isFailoverTriggered ? 'rgba(239, 68, 68, 0.4)' : 'var(--admin-border-glass)'}`,
                      borderRadius: '10px',
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '10px',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '15px' }}>{prov.icon}</span>
                            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--admin-text-main)' }}>{prov.name}</span>
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--admin-text-sub)', marginTop: '2px' }}>{prov.role}</div>
                        </div>
                        <span style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '9999px',
                          background: statusBg,
                          color: statusColor,
                          border: `1px solid ${statusColor}40`,
                          whiteSpace: 'nowrap'
                        }}>
                          {statusLabel}
                        </span>
                      </div>

                      <div style={{
                        marginTop: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '11.5px',
                        background: 'rgba(255, 255, 255, 0.03)',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        flexWrap: 'wrap',
                        gap: '6px'
                      }}>
                        <span style={{ color: '#10b981', fontWeight: 700 }}>🟢 {summary.activeKeys} Active</span>
                        <span style={{ color: '#ef4444', fontWeight: 700 }}>🔴 {summary.commentedKeys} Commented</span>
                        {(summary.partialKeys > 0) && (
                          <span style={{ color: '#f59e0b', fontWeight: 700 }}>🟡 {summary.partialKeys} Partial</span>
                        )}
                        <span style={{ color: 'var(--admin-text-sub)', fontWeight: 600 }}>Total: {summary.totalKeys}</span>
                      </div>
                    </div>

                    {/* 1-Click Master Override Buttons for this Provider */}
                    <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                      <button
                        type="button"
                        onClick={() => handleToggleFailover('comment_all', prov.id)}
                        disabled={updatingFailover || summary.activeKeys === 0}
                        style={{
                          flex: 1,
                          padding: '6px 8px',
                          fontSize: '11px',
                          fontWeight: 800,
                          borderRadius: '6px',
                          border: '1px solid rgba(239, 68, 68, 0.35)',
                          background: 'rgba(239, 68, 68, 0.15)',
                          color: '#ef4444',
                          cursor: summary.activeKeys === 0 ? 'not-allowed' : 'pointer',
                          opacity: summary.activeKeys === 0 ? 0.45 : 1,
                          transition: 'all 0.15s ease'
                        }}
                        title={`Comment out all ${summary.activeKeys} active keys for ${prov.name} to force failover`}
                      >
                        ⚡ Comment Out All
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleFailover('uncomment_all', prov.id)}
                        disabled={updatingFailover || summary.commentedKeys === 0}
                        style={{
                          flex: 1,
                          padding: '6px 8px',
                          fontSize: '11px',
                          fontWeight: 800,
                          borderRadius: '6px',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: '#10b981',
                          cursor: summary.commentedKeys === 0 ? 'not-allowed' : 'pointer',
                          opacity: summary.commentedKeys === 0 ? 0.45 : 1,
                          transition: 'all 0.15s ease'
                        }}
                        title={`Uncomment all ${summary.commentedKeys} commented keys for ${prov.name} to restore normal execution`}
                      >
                        ✅ Restore All
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bulk Actions Bar */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              background: 'var(--admin-bg-elevated)',
              padding: '10px 16px',
              borderRadius: '10px',
              border: '1px solid var(--admin-border-glass)',
              marginBottom: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                  Selected Keys: <strong style={{ color: 'var(--admin-accent-cyan)' }}>{selectedFailoverKeys.size}</strong> / {filteredFailoverKeys.length}
                </span>
                {selectedFailoverKeys.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedFailoverKeys(new Set())}
                    style={{ background: 'none', border: 'none', color: 'var(--admin-text-sub)', fontSize: '11px', cursor: 'pointer', textDecoration: 'underline', padding: 0 }}
                  >
                    Clear Selection
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {selectedFailoverKeys.size > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleToggleFailover('comment_keys', failoverService, Array.from(selectedFailoverKeys))}
                      disabled={updatingFailover}
                      style={{
                        padding: '6px 14px',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        borderRadius: '6px',
                        border: '1px solid rgba(239, 68, 68, 0.45)',
                        background: 'rgba(239, 68, 68, 0.2)',
                        color: '#ef4444',
                        cursor: 'pointer'
                      }}
                    >
                      🔴 Comment Out Selected ({selectedFailoverKeys.size})
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleFailover('uncomment_keys', failoverService, Array.from(selectedFailoverKeys))}
                      disabled={updatingFailover}
                      style={{
                        padding: '6px 14px',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        borderRadius: '6px',
                        border: '1px solid rgba(16, 185, 129, 0.45)',
                        background: 'rgba(16, 185, 129, 0.2)',
                        color: '#10b981',
                        cursor: 'pointer'
                      }}
                    >
                      🟢 Uncomment Selected ({selectedFailoverKeys.size})
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleToggleFailover('comment_all', failoverService)}
                  disabled={updatingFailover || filteredFailoverKeys.filter(k => k.failoverState !== 'commented').length === 0}
                  style={{
                    padding: '6px 12px',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    borderRadius: '6px',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    background: 'rgba(239, 68, 68, 0.15)',
                    color: '#ef4444',
                    cursor: filteredFailoverKeys.filter(k => k.failoverState !== 'commented').length === 0 ? 'not-allowed' : 'pointer',
                    opacity: filteredFailoverKeys.filter(k => k.failoverState !== 'commented').length === 0 ? 0.45 : 1
                  }}
                  title="Comment out all matching active keys"
                >
                  ⚡ Comment Out Filtered ({filteredFailoverKeys.filter(k => k.failoverState !== 'commented').length})
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleFailover('uncomment_all', failoverService)}
                  disabled={updatingFailover || filteredFailoverKeys.filter(k => k.failoverState !== 'active').length === 0}
                  style={{
                    padding: '6px 12px',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    borderRadius: '6px',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#10b981',
                    cursor: filteredFailoverKeys.filter(k => k.failoverState !== 'active').length === 0 ? 'not-allowed' : 'pointer',
                    opacity: filteredFailoverKeys.filter(k => k.failoverState !== 'active').length === 0 ? 0.45 : 1
                  }}
                  title="Uncomment all matching commented keys"
                >
                  ✅ Uncomment Filtered ({filteredFailoverKeys.filter(k => k.failoverState !== 'active').length})
                </button>
              </div>
            </div>

            {/* Granular API Keys Table */}
            <div style={{
              background: 'var(--admin-bg-elevated)',
              border: '1px solid var(--admin-border-glass)',
              borderRadius: '12px',
              overflow: 'hidden',
              marginBottom: '20px'
            }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{
                      background: 'rgba(255, 255, 255, 0.03)',
                      borderBottom: '1px solid var(--admin-border-glass)',
                      color: 'var(--admin-text-sub)',
                      fontSize: '11px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>
                      <th style={{ padding: '10px 14px', width: '38px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={filteredFailoverKeys.length > 0 && selectedFailoverKeys.size === filteredFailoverKeys.length}
                          onChange={() => selectAllFilteredFailoverKeys(filteredFailoverKeys)}
                          style={{ cursor: 'pointer' }}
                        />
                      </th>
                      <th style={{ padding: '10px 14px' }}>API Key Identifier</th>
                      <th style={{ padding: '10px 14px' }}>Provider Service</th>
                      <th style={{ padding: '10px 14px' }}>Config Node(s)</th>
                      <th style={{ padding: '10px 14px' }}>Failover State</th>
                      <th style={{ padding: '10px 14px' }}>Workflows</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Failover Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingFailover && (
                      <tr>
                        <td colSpan={7} style={{ padding: '36px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                          <div style={{ fontSize: '24px', marginBottom: '8px' }}>⏳</div>
                          <div style={{ fontWeight: 700 }}>Scanning workflow nodes for active & commented keys...</div>
                          <div style={{ fontSize: '11.5px', marginTop: '4px' }}>Reading code AST across all target workflows</div>
                        </td>
                      </tr>
                    )}

                    {!loadingFailover && filteredFailoverKeys.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: '36px', textAlign: 'center', color: 'var(--admin-text-sub)' }}>
                          <div style={{ fontSize: '22px', marginBottom: '6px' }}>🔍</div>
                          <div style={{ fontWeight: 700 }}>No API keys found matching current filter.</div>
                          <div style={{ fontSize: '11.5px', marginTop: '4px' }}>
                            Click &ldquo;Rescan Workflow Nodes&rdquo; or select another service/workflow above.
                          </div>
                        </td>
                      </tr>
                    )}

                    {!loadingFailover && filteredFailoverKeys.map((item, idx) => {
                      const isSelected = selectedFailoverKeys.has(item.key);
                      const isCommented = item.isCommented;
                      const isPartial = item.isPartial;
                      const failoverState = item.failoverState || (isCommented ? 'commented' : (isPartial ? 'partial' : 'active'));

                      const statusColor = isCommented ? '#ef4444' : (isPartial ? '#f59e0b' : '#10b981');
                      const statusBg = isCommented ? 'rgba(239, 68, 68, 0.15)' : (isPartial ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)');
                      const statusText = isCommented
                        ? '🔴 Commented Out (Failover Active)'
                        : (isPartial ? `🟡 Partial (${item.commentedAppearances || 0}/${item.totalAppearances || 0} nodes)` : '🟢 Active in Code');

                      return (
                        <tr
                          key={`${item.service}-${item.key}-${idx}`}
                          style={{
                            borderBottom: '1px solid var(--admin-border-glass)',
                            background: isSelected ? 'rgba(239, 68, 68, 0.05)' : (isCommented ? 'rgba(239, 68, 68, 0.03)' : (isPartial ? 'rgba(245, 158, 11, 0.03)' : 'transparent')),
                            transition: 'background 0.15s ease'
                          }}
                        >
                          {/* Checkbox */}
                          <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectFailoverKey(item.key)}
                              style={{ cursor: 'pointer' }}
                            />
                          </td>

                          {/* Key & Copy */}
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <code style={{
                                fontFamily: 'var(--admin-font-mono)',
                                fontSize: '11.5px',
                                color: isCommented ? '#ef4444' : (isPartial ? '#f59e0b' : 'var(--admin-text-main)'),
                                textDecoration: isCommented ? 'line-through' : 'none',
                                opacity: isCommented ? 0.75 : 1,
                                background: 'rgba(255, 255, 255, 0.05)',
                                padding: '2px 6px',
                                borderRadius: '4px'
                              }}>
                                {item.maskedKey}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(item.key);
                                  setCopiedKey(item.key);
                                  setTimeout(() => setCopiedKey(''), 2000);
                                }}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: copiedKey === item.key ? '#10b981' : 'var(--admin-text-sub)',
                                  fontSize: '11px',
                                  cursor: 'pointer',
                                  padding: '2px 4px'
                                }}
                                title="Copy full API key"
                              >
                                {copiedKey === item.key ? '✓' : '📋'}
                              </button>
                            </div>
                          </td>

                          {/* Service Label */}
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '6px',
                              background: 'rgba(255, 255, 255, 0.05)',
                              color: 'var(--admin-text-main)'
                            }}>
                              {item.serviceLabel}
                            </span>
                          </td>

                          {/* Node Names */}
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '280px' }}>
                              {(item.nodeNames || []).map((nName, nIdx) => (
                                <code
                                  key={nIdx}
                                  style={{
                                    fontSize: '10.5px',
                                    padding: '1px 5px',
                                    borderRadius: '4px',
                                    background: 'rgba(6, 182, 212, 0.08)',
                                    color: 'var(--admin-accent-cyan)'
                                  }}
                                >
                                  {nName}
                                </code>
                              ))}
                            </div>
                          </td>

                          {/* Status Tag */}
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: '9999px',
                              background: statusBg,
                              color: statusColor,
                              border: `1px solid ${statusColor}40`,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              textTransform: 'uppercase'
                            }}
                            title={isPartial ? `Commented in ${item.commentedAppearances} nodes, active in ${item.activeAppearances} nodes` : undefined}
                            >
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: statusColor }}></span>
                              {statusText}
                            </span>
                          </td>

                          {/* Workflows */}
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '260px' }}>
                              {(item.workflows || []).map((wfName, wIdx) => {
                                const isWfCommented = item.commentedWorkflows?.includes(wfName);
                                return (
                                  <span
                                    key={wIdx}
                                    style={{
                                      fontSize: '10.5px',
                                      padding: '1px 6px',
                                      borderRadius: '4px',
                                      background: isWfCommented ? 'rgba(239, 68, 68, 0.12)' : 'rgba(255, 255, 255, 0.06)',
                                      color: isWfCommented ? '#ef4444' : 'var(--admin-text-sub)',
                                      border: isWfCommented ? '1px solid rgba(239, 68, 68, 0.25)' : 'none'
                                    }}
                                  >
                                    {wfName.length > 25 ? wfName.slice(0, 22) + '...' : wfName}
                                    {isWfCommented ? ' (Off)' : ''}
                                  </span>
                                );
                              })}
                            </div>
                          </td>

                          {/* Action Toggle Button */}
                          <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                              {isPartial ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleFailover('comment_keys', item.service, [item.key])}
                                    disabled={updatingFailover}
                                    style={{
                                      padding: '4px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 800,
                                      borderRadius: '6px',
                                      border: '1px solid rgba(239, 68, 68, 0.45)',
                                      background: 'rgba(239, 68, 68, 0.15)',
                                      color: '#ef4444',
                                      cursor: 'pointer'
                                    }}
                                    title="Comment out this key in all remaining active nodes to force complete failover"
                                  >
                                    ⚡ Comment All
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleFailover('uncomment_keys', item.service, [item.key])}
                                    disabled={updatingFailover}
                                    style={{
                                      padding: '4px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 800,
                                      borderRadius: '6px',
                                      border: '1px solid rgba(16, 185, 129, 0.45)',
                                      background: 'rgba(16, 185, 129, 0.15)',
                                      color: '#10b981',
                                      cursor: 'pointer'
                                    }}
                                    title="Uncomment across all nodes to restore full operational state"
                                  >
                                    ✅ Restore All
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleToggleFailover(isCommented ? 'uncomment_keys' : 'comment_keys', item.service, [item.key])}
                                  disabled={updatingFailover}
                                  style={{
                                    padding: '5px 12px',
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    borderRadius: '6px',
                                    border: isCommented ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid rgba(239, 68, 68, 0.45)',
                                    background: isCommented ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                    color: isCommented ? '#10b981' : '#ef4444',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease'
                                  }}
                                  title={isCommented ? 'Uncomment this key to reactivate it' : 'Comment out this key to disable it and trigger failover'}
                                >
                                  {isCommented ? '✅ Uncomment Key' : '⚡ Comment Out'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Action Controls Bar: Target Selector & Append vs Manage Tabs (Kept 100% Intact) */}
        {!isErrorRecovery && !isBalanceChecker && !isFailoverControls && (
          <div>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              margin: '18px 0 12px 0'
            }}>
          {/* Target Pipeline Select */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '260px' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
              Target Pipeline:
            </span>
            <select
              value={targetWorkflow}
              onChange={(e) => setTargetWorkflow(e.target.value)}
              className="admin-select"
              style={{
                padding: '8px 12px',
                fontSize: '12.5px',
                fontWeight: 600,
                borderRadius: '9px',
                maxWidth: '460px'
              }}
            >
              <option value="all">
                🌟 All {flagshipWorkflows.length || 12} Flagship Workflows (Simultaneous Cloud Push/Remove)
              </option>
              {flagshipWorkflows.map(wf => {
                let count = '?';
                if (managerCategory === 'video') {
                  count = isBackup ? wf.backupKeysCount : wf.kieKeysCount;
                } else if (managerCategory === 'voice') {
                  count = wf.j2vKeysCount ?? 0;
                } else if (managerCategory === 'cloudconvert') {
                  count = wf.cloudConvertCount ?? 0;
                } else if (managerCategory === 'zvid') {
                  count = wf.zvidCount ?? 0;
                } else if (managerCategory === 'llm') {
                  if (llmTarget === 'all_primary') count = (wf.primaryLlmCount || 0) + (wf.topicAnalyzerCount || 0);
                  else if (llmTarget === 'all_backup') count = (wf.backupLlmCount || 0) + (wf.strategyBackupCount || 0) + (wf.topicAnalyzerBackupCount || 0);
                  else if (llmTarget === 'Config: Primary LLM Master' || llmTarget === 'Config: Critic LLM Master (Primary)') count = wf.primaryLlmCount;
                  else if (llmTarget === 'Config: Strategy Backup LLM Master') count = wf.strategyBackupCount;
                  else if (llmTarget === 'Config: Backup LLM Master' || llmTarget === 'Config: Critic LLM Master (Backup)') count = wf.backupLlmCount;
                  else if (llmTarget === 'Config: Topic Analyzer LLM Master') count = wf.topicAnalyzerCount;
                  else if (llmTarget === 'Config: Topic Analyzer Backup LLM Master') count = wf.topicAnalyzerBackupCount;
                }
                return (
                  <option key={wf.id} value={wf.id}>
                    {wf.name} ({count ?? '?'} active keys)
                  </option>
                );
              })}
            </select>
          </div>

          {/* If in LLM mode, show Target LLM Node Dropdown */}
          {isLlm && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '280px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--admin-text-main)', whiteSpace: 'nowrap' }}>
                Target LLM Node:
              </span>
              <select
                value={llmTarget}
                onChange={(e) => {
                  setLlmTarget(e.target.value);
                  setKeySearchTerm('');
                }}
                className="admin-select"
                style={{
                  padding: '8px 12px',
                  fontSize: '12px',
                  fontWeight: 600,
                  borderRadius: '9px',
                  maxWidth: '480px',
                  borderColor: providerAccent
                }}
              >
                <optgroup label="🌟 Direct Batch Options (Recommended)">
                  <option value="all_primary">
                    ⚡ [DIRECT BATCH] All Primary LLM Nodes (Primary Master + Topic Analyzer)
                  </option>
                  <option value="all_backup">
                    🛡️ [DIRECT BATCH] All Backup LLM Nodes (Backup Master + Strategy Backup + Topic Analyzer Backup)
                  </option>
                </optgroup>
                <optgroup label="⚙️ Template & Main Workflow Nodes">
                  <option value="Config: Primary LLM Master">
                    Config: Primary LLM Master (Gemini 2.5 Flash / Primary Model)
                  </option>
                  <option value="Config: Strategy Backup LLM Master">
                    Config: Strategy Backup LLM Master (GPT-5.1 Strategy Engine)
                  </option>
                  <option value="Config: Backup LLM Master">
                    Config: Backup LLM Master (Failover LLM Provider Pool)
                  </option>
                </optgroup>
                <optgroup label="🔬 Main Workflow Dedicated Nodes">
                  <option value="Config: Topic Analyzer LLM Master">
                    Config: Topic Analyzer LLM Master (Viral All-In-One AI)
                  </option>
                  <option value="Config: Topic Analyzer Backup LLM Master">
                    Config: Topic Analyzer Backup LLM Master (Viral All-In-One AI)
                  </option>
                </optgroup>
                <optgroup label="🔗 Dynamic Inherited Nodes">
                  <option value="Config: Critic LLM Master (Primary)">
                    Config: Critic LLM Master (Primary) [Inherits from Primary Master]
                  </option>
                  <option value="Config: Critic LLM Master (Backup)">
                    Config: Critic LLM Master (Backup) [Inherits from Backup Master]
                  </option>
                </optgroup>
              </select>
            </div>
          )}

          {/* Action Tabs: Append Keys vs Manage / Remove */}
          <div style={{
            display: 'flex',
            gap: '6px',
            background: 'var(--admin-bg-elevated)',
            padding: '3px',
            borderRadius: '10px',
            border: '1px solid var(--admin-border-glass)'
          }}>
            <button
              type="button"
              onClick={() => setActionTab('append')}
              style={{
                padding: '6px 14px',
                borderRadius: '7px',
                border: 'none',
                background: actionTab === 'append' ? (providerAccent + '22') : 'transparent',
                color: actionTab === 'append' ? providerAccent : 'var(--admin-text-sub)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                transition: 'all 0.15s ease'
              }}
            >
              <span>➕</span> Add New Keys
            </button>

            <button
              type="button"
              onClick={() => setActionTab('manage')}
              style={{
                padding: '6px 14px',
                borderRadius: '7px',
                border: 'none',
                background: actionTab === 'manage' ? 'rgba(239, 68, 68, 0.18)' : 'transparent',
                color: actionTab === 'manage' ? '#ef4444' : 'var(--admin-text-sub)',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                transition: 'all 0.15s ease'
              }}
            >
              <span>🗑️</span> Active Keys & Removal ({activeDisplayKeys.length})
            </button>
          </div>
        </div>

        {/* LLM Architecture Explanatory Callout Banner */}
        {isLlm && (
          <div style={{
            margin: '8px 0 16px 0',
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.05)',
            border: '1px solid rgba(16, 185, 129, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '12px',
            lineHeight: '1.5',
            color: 'var(--admin-text-sub)'
          }}>
            <span style={{ fontSize: '18px', flexShrink: 0 }}>💡</span>
            <div>
              <span style={{ fontWeight: 700, color: 'var(--admin-text-main)' }}>LLM Architecture Insight: </span>
              Physical API keys are stored in <code>Config: Primary LLM Master</code>, <code>Config: Strategy Backup LLM Master</code>, <code>Config: Backup LLM Master</code>, and the Topic Analyzer nodes.
              <code>Config: Critic LLM Master (Primary/Backup)</code> automatically and dynamically inherit keys from Primary & Backup LLM Masters at runtime.
              Selecting <strong>"All Primary LLM Nodes"</strong> or <strong>"All Backup LLM Nodes"</strong> directly injects or removes keys across all matching nodes simultaneously!
            </div>
          </div>
        )}

        {/* Voiceover Architecture Explanatory Callout Banner */}
        {isVoice && (
          <div style={{
            margin: '8px 0 16px 0',
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(236, 72, 153, 0.05)',
            border: '1px solid rgba(236, 72, 153, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '12px',
            lineHeight: '1.5',
            color: 'var(--admin-text-sub)'
          }}>
            <span style={{ fontSize: '18px', flexShrink: 0 }}>🎙️</span>
            <div>
              <span style={{ fontWeight: 700, color: 'var(--admin-text-main)' }}>Voiceover Engine Architecture: </span>
              Credentials in <code>Config: json2video Keys</code> drive <code>elevenlabs-v4</code> expressive narration (with Audio Tags) and caption generation across all scenes.
              You can paste pure API keys (one per line) or <code>apiKey,projectId</code> pairs.
              The system automatically parses and injects rotation objects into n8n Cloud and MongoDB Atlas.
            </div>
          </div>
        )}

        {/* CloudConvert Pipeline Explanatory Callout Banner */}
        {isCloudConvert && (
          <div style={{
            margin: '8px 0 16px 0',
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(59, 130, 246, 0.05)',
            border: '1px solid rgba(59, 130, 246, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '12px',
            lineHeight: '1.5',
            color: 'var(--admin-text-sub)'
          }}>
            <span style={{ fontSize: '18px', flexShrink: 0 }}>🔄</span>
            <div>
              <span style={{ fontWeight: 700, color: 'var(--admin-text-main)' }}>Audio Normalization Bridge: </span>
              <code>Config: CloudConvert Master</code> balances audio levels, applies ducking, and generates synchronized MP3 tracks.
              Paste CloudConvert JWT bearer tokens (one per line). Long tokens are cleanly truncated for readability while fully preserved for API calls.
            </div>
          </div>
        )}

        {/* Zvid Render Engine Explanatory Callout Banner */}
        {isZvid && (
          <div style={{
            margin: '8px 0 16px 0',
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(244, 63, 94, 0.05)',
            border: '1px solid rgba(244, 63, 94, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '12px',
            lineHeight: '1.5',
            color: 'var(--admin-text-sub)'
          }}>
            <span style={{ fontSize: '18px', flexShrink: 0 }}>⚡</span>
            <div>
              <span style={{ fontWeight: 700, color: 'var(--admin-text-main)' }}>Video Render Engine: </span>
              <code>Config: Zvid Master</code> manages render queue tokens for stitching 5 multi-track visual scenes into 75-second high-definition MP4 videos.
              Paste <code>zvid_...</code> rotation keys (one per line) to expand render throughput across all {flagshipWorkflows.length || 12} workflows simultaneously.
            </div>
          </div>
        )}

        {/* TAB 1: ADD / APPEND KEYS */}
        {actionTab === 'append' && (
          <form onSubmit={handleAppendKeys}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{
                background: 'var(--admin-bg-elevated)',
                padding: '16px',
                borderRadius: '12px',
                border: '1px solid var(--admin-border-glass)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <label style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--admin-text-main)' }}>
                    Paste {providerLabel} API Keys:
                  </label>
                  <span style={{
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: detectedAppendCount > 0 ? providerAccent : 'var(--admin-text-sub)'
                  }}>
                    {detectedAppendCount} new valid key{detectedAppendCount === 1 ? '' : 's'} detected
                  </span>
                </div>

                <textarea
                  value={keysInput}
                  onChange={(e) => setKeysInput(e.target.value)}
                  rows={4}
                  className="admin-textarea"
                  placeholder={
                    isVoice
                      ? "e81d4fb08c1a29367d79b9d3,prj_voice_01\nad93fc129b51720280eab511077d4242"
                      : isCloudConvert
                      ? "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5jbG91ZGNvbnZlcnQuY29tIiwic3ViIjoi...\neyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL2FwaS5jbG91ZGNvbnZlcnQuY29tIiwic3ViIjoi..."
                      : isZvid
                      ? "zvid_live_829fa12b9c51720280eab511\nzvid_live_4490cb221a9987f6543210ab"
                      : isLlm
                      ? (llmTarget.includes('primary') || llmTarget.includes('Primary')
                          ? "sk-xt-e2786f0d32f17f1a0211ec5f1333c45379691ec0d6f9c954\nsk-xt-450bf12af511af1eceb44dd398886c93a08b8bc52341e623"
                          : "93fa453252mshd676e411e75bd70p175580jsn4e69cd205b0a\neebced792emsh92d38cce4af7791p1609cfjsnac695534647")
                      : (isBackup
                          ? "sk-live-bc4a502645e8449d98e6b1e738ca3646d7c68093036cb7a8\nsk-live-41cf4f6c5650367c3ea805aa058897fb6464c0e25e282b65"
                          : "ad82c01b9b51720280eab511077d4242\nc60c4e8391441ef89abdd2dcbb9936fa")
                  }
                  style={{
                    fontFamily: 'var(--admin-font-mono)',
                    fontSize: '12.5px',
                    lineHeight: '1.6',
                    background: 'var(--admin-bg-surface)'
                  }}
                />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap', gap: '10px' }}>
                  <span style={{ fontSize: '11.5px', color: 'var(--admin-text-sub)' }}>
                    🛡️ Auto-deduplicates keys, preserves existing rotation, and backs up to MongoDB Atlas.
                  </span>

                  <button
                    type="submit"
                    disabled={appending || detectedAppendCount === 0}
                    className="admin-btn"
                    style={{
                      padding: '9px 20px',
                      borderRadius: '9px',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      color: '#fff',
                      background: isVoice
                        ? 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)'
                        : isCloudConvert
                        ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)'
                        : isZvid
                        ? 'linear-gradient(135deg, #f43f5e 0%, #be123c 100%)'
                        : isLlm
                        ? (llmTarget.includes('primary') || llmTarget.includes('Primary')
                            ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                            : 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)')
                        : (isBackup
                            ? 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)'
                            : 'linear-gradient(135deg, var(--admin-accent-cyan) 0%, var(--admin-accent-blue) 100%)'),
                      border: 'none',
                      cursor: (appending || detectedAppendCount === 0) ? 'not-allowed' : 'pointer',
                      opacity: (appending || detectedAppendCount === 0) ? 0.6 : 1,
                      boxShadow: '0 4px 14px rgba(0,0,0,0.2)'
                    }}
                  >
                    {appending ? 'Pushing to Cloud...' : `🚀 Push ${detectedAppendCount > 0 ? detectedAppendCount : ''} Keys to Cloud`}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* TAB 2: ACTIVE KEYS & REMOVAL */}
        {actionTab === 'manage' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            
            {/* Search Filter Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '12px 16px',
              borderRadius: '12px',
              background: 'var(--admin-bg-elevated)',
              border: '1px solid var(--admin-border-glass)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '240px' }}>
                <input
                  type="text"
                  value={keySearchTerm}
                  onChange={(e) => setKeySearchTerm(e.target.value)}
                  placeholder={`🔍 Filter keys...`}
                  className="admin-input"
                  style={{
                    padding: '7px 12px',
                    fontSize: '12px',
                    borderRadius: '8px',
                    maxWidth: '360px',
                    background: 'var(--admin-bg-surface)'
                  }}
                />
                {keySearchTerm && (
                  <button
                    type="button"
                    onClick={() => setKeySearchTerm('')}
                    style={{
                      padding: '4px 8px',
                      borderRadius: '6px',
                      border: 'none',
                      background: 'rgba(255,255,255,0.08)',
                      color: 'var(--admin-text-sub)',
                      fontSize: '11px',
                      cursor: 'pointer'
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '12px', color: 'var(--admin-text-sub)', fontWeight: 600 }}>
                  Showing {filteredActiveKeys.length} of {activeDisplayKeys.length} keys
                </span>
                <button
                  type="button"
                  onClick={() => fetchWorkflows(true)}
                  disabled={syncingCloud}
                  className="admin-btn admin-btn-secondary"
                  style={{ padding: '5px 10px', fontSize: '11.5px', borderRadius: '7px' }}
                >
                  {syncingCloud ? 'Syncing...' : '🔄 Refresh'}
                </button>
              </div>
            </div>

            {/* Active Keys List */}
            <div style={{
              maxHeight: '280px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              paddingRight: '4px'
            }}>
              {filteredActiveKeys.length === 0 ? (
                <div style={{
                  padding: '32px 20px',
                  textAlign: 'center',
                  color: 'var(--admin-text-sub)',
                  fontSize: '12.5px',
                  border: '1px dashed var(--admin-border-glass)',
                  borderRadius: '10px',
                  background: 'var(--admin-bg-elevated)'
                }}>
                  {activeDisplayKeys.length === 0
                    ? `No active ${providerLabel} keys found for this workflow. Click "Refresh" or add keys using the Add New Keys tab.`
                    : `No keys matched search "${keySearchTerm}".`}
                </div>
              ) : (
                filteredActiveKeys.map((key, idx) => {
                  const isCopied = copiedKey === key;
                  return (
                    <div
                      key={key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 14px',
                        borderRadius: '9px',
                        background: 'var(--admin-bg-elevated)',
                        border: '1px solid var(--admin-border-glass)',
                        fontSize: '12px',
                        gap: '12px',
                        transition: 'background 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                        <span style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '6px',
                          background: 'rgba(255, 255, 255, 0.04)',
                          color: 'var(--admin-text-sub)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '10.5px',
                          fontWeight: 700,
                          flexShrink: 0
                        }}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <code
                          title={key}
                          style={{
                            fontFamily: 'var(--admin-font-mono)',
                            fontSize: '11.5px',
                            color: 'var(--admin-text-main)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {key.length > 55 ? `${key.slice(0, 26)}...${key.slice(-16)}` : key}
                        </code>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => handleCopyKey(key)}
                          style={{
                            padding: '4px 9px',
                            borderRadius: '6px',
                            background: 'transparent',
                            border: '1px solid var(--admin-border-glass)',
                            color: isCopied ? '#10b981' : 'var(--admin-text-sub)',
                            fontSize: '11px',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                          title="Copy key to clipboard"
                        >
                          {isCopied ? '✓ Copied' : '📋 Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveKeys([key], 'individual')}
                          disabled={removing}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '6px',
                            background: 'rgba(239, 68, 68, 0.12)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            color: '#ef4444',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          🗑️ Remove
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bulk Removal Drawer */}
            <div style={{
              padding: '16px',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.03)',
              border: '1px solid rgba(239, 68, 68, 0.2)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#ef4444' }}>
                  Bulk Remove (Paste Multiple Keys Below):
                </span>
                <span style={{ fontSize: '11px', color: detectedRemoveCount > 0 ? '#ef4444' : 'var(--admin-text-sub)', fontWeight: 600 }}>
                  {detectedRemoveCount} keys to remove
                </span>
              </div>
              <textarea
                value={removeKeysInput}
                onChange={(e) => setRemoveKeysInput(e.target.value)}
                rows={2}
                className="admin-textarea"
                placeholder="Paste keys to remove (one per line, or separated by commas)..."
                style={{ fontFamily: 'var(--admin-font-mono)', fontSize: '12px', background: 'var(--admin-bg-surface)' }}
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginTop: '10px' }}>
                <span style={{ fontSize: '11px', color: 'var(--admin-text-sub)' }}>
                  ⚠️ Only exact matching keys will be deleted. All other keys remain intact.
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveKeys(removeKeysInput, 'bulk')}
                  disabled={removing || detectedRemoveCount === 0}
                  className="admin-btn"
                  style={{
                    background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
                    color: '#fff',
                    border: 'none',
                    padding: '7px 16px',
                    borderRadius: '8px',
                    fontWeight: 700,
                    fontSize: '12px',
                    cursor: (removing || detectedRemoveCount === 0) ? 'not-allowed' : 'pointer',
                    opacity: (removing || detectedRemoveCount === 0) ? 0.6 : 1
                  }}
                >
                  {removing ? 'Removing...' : `🗑️ Remove ${detectedRemoveCount > 0 ? detectedRemoveCount : ''} Keys`}
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      )}

        {/* 5. Sleek Live MCP Execution Terminal */}
        {logs.length > 0 && (
          <div style={{
            marginTop: '18px',
            borderRadius: '12px',
            background: '#070a12',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            overflow: 'hidden',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)'
          }}>
            {/* Terminal Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 14px',
              background: '#0d111a',
              borderBottom: '1px solid rgba(255, 255, 255, 0.06)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981' }} />
                <span style={{
                  fontFamily: 'var(--admin-font-mono)',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  color: 'var(--admin-text-sub)',
                  letterSpacing: '0.06em'
                }}>
                  LIVE MCP DISPATCH CONSOLE ({logs.length} EVENTS)
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--admin-text-sub)',
                    fontSize: '11px',
                    cursor: 'pointer',
                    padding: '2px 6px'
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setIsConsoleExpanded(!isConsoleExpanded)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--admin-text-sub)',
                    fontSize: '11px',
                    cursor: 'pointer',
                    padding: '2px 6px'
                  }}
                >
                  {isConsoleExpanded ? 'Minimize' : 'Expand'}
                </button>
              </div>
            </div>

            {/* Terminal Output */}
            {isConsoleExpanded && (
              <div style={{
                padding: '12px 14px',
                fontFamily: 'var(--admin-font-mono)',
                fontSize: '11.5px',
                lineHeight: '1.6',
                maxHeight: '160px',
                overflowY: 'auto'
              }}>
                {logs.map((log, idx) => (
                  <div key={idx} style={{
                    color: log.includes('❌') ? '#ef4444' : log.includes('✅') ? '#34d399' : log.includes('⚠️') ? '#f59e0b' : '#38bdf8',
                    padding: '1px 0'
                  }}>
                    {log}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
