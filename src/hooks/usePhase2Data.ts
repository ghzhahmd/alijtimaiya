/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * خطاف تفاعلي لقراءة ومراقبة بيانات المرحلة الثانية (مشاريع، مبادرات، حملات، عدادات حية)
 * يضمن إعادة تصيير الواجهة تلقائياً فور اكتمال المزامنة من Supabase أو التحديث الإداري
 */

import { useState, useEffect, useCallback } from 'react';
import { dbPhase2 } from '../services/db_phase2';
import { saasService } from '../services/saas';
import { ImpactMakerItem } from '../types/phase3';
import {
  Project,
  Initiative,
  Campaign,
  Donation,
  NewsTickerItem,
  NewsTickerSettings,
  EventItem,
  Partner,
  PartnersShowcaseConfig,
  AwarenessArticle,
  SocialCase,
  VolunteerOpportunity,
  VolunteerShowcaseConfig,
  VolunteerApplication,
  TransparencyItem,
  SystemReport,
  ImpactStoryReport,
} from '../types/phase2';

let lastGlobalHookSyncAt = 0;

export function usePhase2Data() {
  const [projects, setProjects] = useState<Project[]>(() => dbPhase2.getProjects());
  const [initiatives, setInitiatives] = useState<Initiative[]>(() => dbPhase2.getInitiatives());
  const [campaigns, setCampaigns] = useState<Campaign[]>(() => dbPhase2.getCampaigns());
  const [donations, setDonations] = useState<Donation[]>(() => dbPhase2.getDonations());
  const [events, setEvents] = useState<EventItem[]>(() => dbPhase2.getEvents());
  const [partners, setPartners] = useState<Partner[]>(() => dbPhase2.getPartners());
  const [partnersShowcaseConfig, setPartnersShowcaseConfig] = useState<PartnersShowcaseConfig>(() =>
    dbPhase2.getPartnersShowcaseConfig()
  );
  const [liveCounters, setLiveCounters] = useState(() => dbPhase2.getPlatformLiveCounters());
  const [newsTickerItems, setNewsTickerItems] = useState<NewsTickerItem[]>(() => dbPhase2.getNewsTickerItems());
  const [newsTickerSettings, setNewsTickerSettings] = useState<NewsTickerSettings>(() => dbPhase2.getNewsTickerSettings());
  const [awarenessArticles, setAwarenessArticles] = useState<AwarenessArticle[]>(() => dbPhase2.getAwarenessArticles());
  const [socialCases, setSocialCases] = useState<SocialCase[]>(() => dbPhase2.getSocialCases());
  const [volunteerOpportunities, setVolunteerOpportunities] = useState<VolunteerOpportunity[]>(() =>
    dbPhase2.getVolunteerOpportunities()
  );
  const [volunteerShowcaseConfig, setVolunteerShowcaseConfig] = useState<VolunteerShowcaseConfig>(() =>
    dbPhase2.getVolunteerShowcaseConfig()
  );
  const [volunteerApplications, setVolunteerApplications] = useState<VolunteerApplication[]>(() =>
    dbPhase2.getVolunteerApplications()
  );
  const [transparencyItems, setTransparencyItems] = useState<TransparencyItem[]>(() =>
    dbPhase2.getTransparencyItems()
  );
  const [reports, setReports] = useState<SystemReport[]>(() => dbPhase2.getSystemReports());
  const [impactReports, setImpactReports] = useState<ImpactStoryReport[]>(() => dbPhase2.getImpactReports());
  const [impactMakers, setImpactMakers] = useState<ImpactMakerItem[]>(() => saasService.getImpactMakers());
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [hasCompletedInitialSync, setHasCompletedInitialSync] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return Boolean(window.localStorage.getItem('al_ijtimaiah_p2_last_sync_at'));
    } catch {
      return false;
    }
  });
  const [syncError, setSyncError] = useState<string | null>(null);
  const [volunteerSyncError, setVolunteerSyncError] = useState<string | null>(() =>
    dbPhase2.getVolunteerSyncError()
  );

  const refreshAll = useCallback(() => {
    setProjects(dbPhase2.getProjects());
    setInitiatives(dbPhase2.getInitiatives());
    setCampaigns(dbPhase2.getCampaigns());
    setDonations(dbPhase2.getDonations());
    setEvents(dbPhase2.getEvents());
    setPartners(dbPhase2.getPartners());
    setPartnersShowcaseConfig(dbPhase2.getPartnersShowcaseConfig());
    setLiveCounters(dbPhase2.getPlatformLiveCounters());
    setNewsTickerItems(dbPhase2.getNewsTickerItems());
    setNewsTickerSettings(dbPhase2.getNewsTickerSettings());
    setAwarenessArticles(dbPhase2.getAwarenessArticles());
    setSocialCases(dbPhase2.getSocialCases());
    setVolunteerOpportunities(dbPhase2.getVolunteerOpportunities());
    setVolunteerShowcaseConfig(dbPhase2.getVolunteerShowcaseConfig());
    setVolunteerApplications(dbPhase2.getVolunteerApplications());
    setTransparencyItems(dbPhase2.getTransparencyItems());
    setReports(dbPhase2.getSystemReports());
    setImpactReports(dbPhase2.getImpactReports());
    setImpactMakers(saasService.getImpactMakers());
    setVolunteerSyncError(dbPhase2.getVolunteerSyncError());
  }, []);

  const resyncNow = useCallback(async () => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      await dbPhase2.syncAllFromSupabase();
      refreshAll();
    } catch (err: any) {
      setSyncError(err?.message || 'تعذرت المزامنة الفورية مع الخادم');
    } finally {
      setIsSyncing(false);
      setHasCompletedInitialSync(true);
    }
  }, [refreshAll]);

  useEffect(() => {
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ table?: string }>;
      const table = customEvent.detail?.table;

      if (!table || table === 'projects') {
        setProjects(dbPhase2.getProjects());
      }
      if (!table || table === 'initiatives') {
        setInitiatives(dbPhase2.getInitiatives());
      }
      if (!table || table === 'campaigns') {
        setCampaigns(dbPhase2.getCampaigns());
      }
      if (!table || table === 'donations') {
        setDonations(dbPhase2.getDonations());
        setCampaigns(dbPhase2.getCampaigns());
      }
      if (!table || table === 'events') {
        setEvents(dbPhase2.getEvents());
      }
      if (!table || table === 'partners') {
        setPartners(dbPhase2.getPartners());
      }
      if (!table || table === 'partners_showcase_config') {
        setPartnersShowcaseConfig(dbPhase2.getPartnersShowcaseConfig());
      }
      if (!table || table === 'news_ticker') {
        setNewsTickerItems(dbPhase2.getNewsTickerItems());
      }
      if (!table || table === 'news_ticker_settings') {
        setNewsTickerSettings(dbPhase2.getNewsTickerSettings());
      }
      if (!table || table === 'awareness_articles' || table === 'editorial_articles_config') {
        setAwarenessArticles(dbPhase2.getAwarenessArticles());
      }
      if (!table || table === 'social_cases') {
        setSocialCases(dbPhase2.getSocialCases());
      }
      if (!table || table === 'volunteer_opportunities') {
        setVolunteerOpportunities(dbPhase2.getVolunteerOpportunities());
        setVolunteerSyncError(dbPhase2.getVolunteerSyncError());
      }
      if (!table || table === 'volunteer_showcase_config') {
        setVolunteerShowcaseConfig(dbPhase2.getVolunteerShowcaseConfig());
      }
      if (!table || table === 'volunteer_applications') {
        setVolunteerApplications(dbPhase2.getVolunteerApplications());
      }
      if (!table || table === 'transparency_items' || table === 'reports') {
        setTransparencyItems(dbPhase2.getTransparencyItems());
        setReports(dbPhase2.getSystemReports());
      }
      if (!table || table === 'impact_reports') {
        setImpactReports(dbPhase2.getImpactReports());
      }
      setImpactMakers(saasService.getImpactMakers());
      setLiveCounters(dbPhase2.getPlatformLiveCounters());
    };

    const handleAwarenessUpdate = () => {
      setAwarenessArticles(dbPhase2.getAwarenessArticles());
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('al_ijtimaiah_p2_updated', handleUpdate);
      window.addEventListener('awareness_articles_changed', handleAwarenessUpdate);
      window.addEventListener('online', handleUpdate);
      window.addEventListener('focus', handleUpdate);
    }

    const timer = setTimeout(refreshAll, 150);
    let isStale = false;
    try {
      const lastAt = window.localStorage.getItem('al_ijtimaiah_p2_last_sync_at');
      isStale = !lastAt || Date.now() - Date.parse(lastAt) > 60000;
    } catch {
      isStale = true;
    }
    const now = Date.now();
    const recentlyTriggered = now - lastGlobalHookSyncAt < 8000;
    if (
      !recentlyTriggered &&
      (isStale ||
        dbPhase2.getEvents().length === 0 ||
        dbPhase2.getPartners().length === 0 ||
        dbPhase2.getVolunteerOpportunities().length === 0 ||
        dbPhase2.getProjects().length === 0)
    ) {
      lastGlobalHookSyncAt = now;
      resyncNow().catch(() => {});
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('al_ijtimaiah_p2_updated', handleUpdate);
        window.removeEventListener('awareness_articles_changed', handleAwarenessUpdate);
        window.removeEventListener('online', handleUpdate);
        window.removeEventListener('focus', handleUpdate);
      }
      clearTimeout(timer);
    };
  }, [refreshAll, resyncNow]);

  return {
    projects,
    initiatives,
    campaigns,
    donations,
    events,
    partners,
    partnersShowcaseConfig,
    liveCounters,
    newsTickerItems,
    newsTickerSettings,
    awarenessArticles,
    socialCases,
    volunteerOpportunities,
    volunteerShowcaseConfig,
    volunteerApplications,
    transparencyItems,
    reports,
    impactReports,
    publishedImpactStories: impactReports.filter(
      (r) => Boolean(r.is_verified) && Boolean(r.consent_approved) && Boolean(r.is_published)
    ),
    impactMakers,
    isSyncing,
    hasCompletedInitialSync,
    syncError,
    volunteerSyncError,
    refreshAll,
    resyncNow,
  };
}
