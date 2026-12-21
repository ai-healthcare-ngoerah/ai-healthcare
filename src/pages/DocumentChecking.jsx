import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  File,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
  BookOpen,
  History,
  Plus,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { checkDocumentClaim, getDocumentHistoryById } from '../services/api';
import { useNotification } from '../context/NotificationContext';
import './DocumentChecking.css';

const DocumentChecking = () => {
  const { t } = useTranslation();
  const { showToast, confirmAction } = useNotification();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef(null);
  const skipFetchIdRef = useRef(null);

  const checkId = searchParams.get('id');

  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [showUploader, setShowUploader] = useState(!checkId);

  useEffect(() => {
    if (checkId) {
      setShowUploader(false);
      if (skipFetchIdRef.current === checkId) {
        skipFetchIdRef.current = null;
        return;
      }
      setError('');
      const fetchResult = async () => {
        setAnalyzing(true);
        try {
          const data = await getDocumentHistoryById(checkId);
          setResult(data);
        } catch (err) {
          setResult(null);
          setError(err.message || t('claimBpjs.history.loadError'));
        } finally {
          setAnalyzing(false);
        }
      };
      fetchResult();
    } else {
      setResult(null);
      setShowUploader(true);
    }
  }, [checkId, t]);

  const ensureArray = (val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') return [val];
    return [];
  };

  const ensureCompleteItems = (val) => {
    const items = ensureArray(val);
    const seen = new Set();
    const out = [];
    items.forEach((entry) => {
      String(entry || '')
        .split(/[,;\n]+/)
        .map((part) => part.trim())
        .filter(Boolean)
        .forEach((part) => {
          const key = part.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            out.push(part);
          }
        });
    });
    return out;
  };

  const CATEGORY_LABELS = [
    { key: 'analisa_aturan_bak', label: t('claimBpjs.result.categories.analisa_aturan_bak') },
    { key: 'analisa_aturan_klinis', label: t('claimBpjs.result.categories.analisa_aturan_klinis') },
    { key: 'analisa_permenkes', label: t('claimBpjs.result.categories.analisa_permenkes') },
    { key: 'analisa_aturan_coding_medis', label: t('claimBpjs.result.categories.analisa_aturan_coding_medis') },
  ];

  const extractCategoryGroups = (rawVal, legacyFallback = null) => {
    if (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal)) {
      return CATEGORY_LABELS.map(({ key, label }) => ({
        key,
        label,
        items: ensureArray(rawVal[key]),
      })).filter((group) => group.items.length > 0);
    }
    const flat = ensureArray(rawVal ?? legacyFallback);
    return flat.length > 0 ? [{ key: 'general', label: null, items: flat }] : [];
  };

  const handleSelectedFile = (selected) => {
    if (!selected) return;
    if (!selected.name.toLowerCase().endsWith('.pdf')) {
      setError(t('claimBpjs.page.pdfError'));
      return;
    }
    setError('');
    setFile(selected);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (analyzing) return;
    const dropped = e.dataTransfer?.files?.[0];
    handleSelectedFile(dropped);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;

    setAnalyzing(true);
    setError('');
    setResult(null);

    try {
      const response = await checkDocumentClaim(file);
      setResult(response);
      setShowUploader(false);

      if (response.check_id) {
        skipFetchIdRef.current = response.check_id;
        setSearchParams({ id: response.check_id });
      }

      showToast({
        type: 'success',
        title: t('claimBpjs.toast.analyzeSuccessTitle'),
        message: t('claimBpjs.toast.analyzeSuccessMsg'),
      });
    } catch (err) {
      setError(err.message || t('claimBpjs.toast.defaultError'));
      showToast({
        type: 'error',
        title: t('claimBpjs.toast.analyzeErrorTitle'),
        message: err.message || t('claimBpjs.toast.analyzeErrorMsg'),
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRemoveFile = () => {
    confirmAction({
      title: t('claimBpjs.deleteConfirm.title'),
      message: t('claimBpjs.deleteConfirm.message'),
      type: 'warning',
      confirmText: t('claimBpjs.deleteConfirm.confirmBtn'),
      onConfirm: () => {
        setFile(null);
        setResult(null);
        setError('');
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        setSearchParams({});
        showToast({
          type: 'info',
          message: t('claimBpjs.toast.deleteSuccessMsg'),
        });
      },
    });
  };

  const handleNewCheck = () => {
    setFile(null);
    setResult(null);
    setError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setShowUploader(true);
    setSearchParams({});
  };

  const renderCategoryBlocks = (groups) => (
    <div className="bpjs-category-list">
      {groups.map((group) => (
        <div key={group.key} className="bpjs-category-group">
          {group.label && <h4 className="bpjs-category-title">{group.label}</h4>}
          <ul className="bpjs-items-list">
            {group.items.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );

  const renderReport = () => {
    const evalData = result.evaluation || {};
    const completeItems = ensureCompleteItems(evalData.complete ?? evalData.Complete);
    const incompleteGroups = extractCategoryGroups(evalData.incomplete, evalData.Incomplete);
    const suggestionGroups = extractCategoryGroups(
      evalData.improvement_suggestions,
      evalData.Suggestion
    );
    const referenceItems = ensureArray(
      evalData.sumber_referensi ?? evalData.Sumber_Referensi ?? result.sumber_referensi
    );

    return (
      <div className="bpjs-report animate-fade-in">
        <div className="bpjs-report-title-row">
          <h2 className="bpjs-report-title">{t('claimBpjs.result.sectionTitle')}</h2>
          <span className="bpjs-report-context">
            {file?.name || (checkId ? t('claimBpjs.result.savedNotice') : '')}
          </span>
        </div>

        {completeItems.length > 0 && (
          <section
            aria-labelledby="bpjs-complete-heading"
            className="bpjs-report-card bpjs-report-card--complete"
          >
            <div className="bpjs-section-header">
              <h3 id="bpjs-complete-heading" className="bpjs-section-title">
                <CheckCircle2 size={18} className="bpjs-icon-complete" aria-hidden="true" />
                <span>{t('claimBpjs.result.complete')}</span>
              </h3>
            </div>
            <div className="bpjs-complete-grid">
              {completeItems.map((item, idx) => (
                <div key={idx} className="bpjs-complete-item">
                  <CheckCircle2
                    size={16}
                    className="bpjs-complete-item-icon"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {incompleteGroups.length > 0 && (
          <section
            aria-labelledby="bpjs-incomplete-heading"
            className="bpjs-report-card bpjs-report-card--findings"
          >
            <div className="bpjs-section-header">
              <h3 id="bpjs-incomplete-heading" className="bpjs-section-title">
                <XCircle size={18} className="bpjs-icon-incomplete" aria-hidden="true" />
                <span>{t('claimBpjs.result.incomplete')}</span>
              </h3>
            </div>
            {renderCategoryBlocks(incompleteGroups)}
          </section>
        )}

        {suggestionGroups.length > 0 && (
          <section
            aria-labelledby="bpjs-suggestions-heading"
            className="bpjs-report-card bpjs-report-card--suggestions"
          >
            <div className="bpjs-section-header">
              <h3 id="bpjs-suggestions-heading" className="bpjs-section-title">
                <AlertCircle size={18} className="bpjs-icon-suggestion" aria-hidden="true" />
                <span>{t('claimBpjs.result.suggestion')}</span>
              </h3>
            </div>
            {renderCategoryBlocks(suggestionGroups)}
          </section>
        )}

        {referenceItems.length > 0 && (
          <section
            aria-labelledby="bpjs-references-heading"
            className="bpjs-report-card bpjs-report-card--references"
          >
            <div className="bpjs-section-header">
              <h3 id="bpjs-references-heading" className="bpjs-section-title">
                <BookOpen size={17} className="bpjs-icon-reference" aria-hidden="true" />
                <span>{t('claimBpjs.result.rag')}</span>
              </h3>
            </div>
            <ul className="bpjs-reference-list">
              {referenceItems.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  };

  return (
    <div className="service-sheet bpjs-workspace animate-fade-in">
      <div className="service-sheet-head">
        <div className="bpjs-header-text">
          <h1 className="bpjs-header-title">{t('claimBpjs.page.title')}</h1>
          <p className="bpjs-header-subtitle">{t('claimBpjs.page.subtitle')}</p>
        </div>

        <div className="bpjs-header-actions">
          <Link to="/app/bpjs-claim/history" className="bpjs-nav-btn">
            <History size={16} aria-hidden="true" />
            <span>{t('claimBpjs.page.backToHistory')}</span>
          </Link>
          {(!showUploader || result) && (
            <button
              type="button"
              onClick={handleNewCheck}
              className="bpjs-nav-btn bpjs-nav-btn--primary"
            >
              <Plus size={16} aria-hidden="true" />
              <span>{t('claimBpjs.page.newCheckBtn')}</span>
            </button>
          )}
        </div>
      </div>

      {showUploader && (
        <div className="service-sheet-band">
          <h2 className="bpjs-section-heading">{t('claimBpjs.page.uploadTitle')}</h2>
          <form onSubmit={handleUpload}>
            <input
              ref={fileInputRef}
              id="file-upload"
              type="file"
              style={{ display: 'none' }}
              onChange={(e) => handleSelectedFile(e.target.files?.[0])}
              accept=".pdf"
              disabled={analyzing}
            />

            <button
              type="button"
              className={`bpjs-dropzone${isDragging ? ' bpjs-dropzone--dragging' : ''}`}
              onClick={() => !analyzing && fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                if (!analyzing) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              disabled={analyzing}
            >
              <Upload size={30} className="bpjs-dropzone-icon" aria-hidden="true" />
              <span className="bpjs-dropzone-title">
                {isDragging
                  ? t('claimBpjs.page.dropzoneDragTitle')
                  : t('claimBpjs.page.dropzoneTitle')}
              </span>
              <span className="bpjs-dropzone-desc">{t('claimBpjs.page.dropzoneDesc')}</span>
            </button>

            {file && (
              <div className="bpjs-file-row">
                <div className="bpjs-file-meta">
                  <File size={18} className="bpjs-icon-complete" aria-hidden="true" />
                  <span className="bpjs-file-name">{file.name}</span>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  disabled={analyzing}
                  className="bpjs-remove-btn"
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>{t('claimBpjs.page.deleteBtn')}</span>
                </button>
              </div>
            )}

            <button
              type="submit"
              className="btn-primary bpjs-submit-btn"
              disabled={!file || analyzing}
            >
              {analyzing ? (
                <>
                  <Loader2 className="animate-spin" size={18} aria-hidden="true" />
                  <span>{t('claimBpjs.page.analyzingBtn')}</span>
                </>
              ) : (
                <span>{t('claimBpjs.page.startBtn')}</span>
              )}
            </button>
          </form>
        </div>
      )}

      <div className="service-sheet-band bpjs-report-band">
        {error && (
          <div className="bpjs-error-banner animate-fade-in" role="alert">
            <AlertCircle size={18} className="bpjs-error-icon" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {result ? (
          renderReport()
        ) : (
          !error && (
            <div className="bpjs-status-state" role="status" aria-live="polite">
              {analyzing && <Loader2 className="animate-spin" size={18} aria-hidden="true" />}
              <span>
                {analyzing
                  ? checkId
                    ? t('claimBpjs.result.loadingHistoryMsg')
                    : t('claimBpjs.result.analyzingMsg')
                  : t('claimBpjs.result.emptyMsg')}
              </span>
            </div>
          )
        )}
      </div>
    </div>
  );
};

export default DocumentChecking;
