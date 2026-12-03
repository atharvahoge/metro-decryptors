import type { CombinedAssetStatus, SupportedLanguage } from '../types/api';

export interface TranslationStrings {
  appName: string;
  tagline: string;
  skipToContent: string;
  activeStationLabel: string;
  toggleNavMenu: string;
  footerTagline: string;
  footerGuarantee: string;
  dismiss: string;
  retry: string;
  loadingLabel: string;
  navDashboard: string;
  navPlanner: string;
  navExplorer: string;
  navReport: string;
  navAssistant: string;
  navAdmin: string;
  navAnalytics: string;
  planAccessibleRoute: string;
  originLabel: string;
  destinationLabel: string;
  mobilityProfileLabel: string;
  profileWheelchair: string;
  profileElderly: string;
  profileLowVision: string;
  profileStroller: string;
  profileGeneral: string;
  profileCustom: string;
  hardConstraintsTitle: string;
  requireStepFree: string;
  noRouteTitle: string;
  verifiedRouteTitle: string;
  uncertainRouteTitle: string;
  offlineBannerTitle: string;
  offlineLimitationsTitle: string;
  offlineWorksList: string;
  offlineUnavailableList: string;
  submitIncident: string;
  stationExplorerTitle: string;
  infrastructureInspectorTitle: string;
  caregiverCardTitle: string;
  simulatedDataLabel: string;

  // Status labels
  statusVerified: string;
  statusStale: string;
  statusUnverified: string;
  statusReportedDown: string;
  statusConfirmedUnavailable: string;
  dimVerification: string;
  dimFreshness: string;
  dimOperational: string;

  // Dashboard
  dashBadge: string;
  dashSubtitle: string;
  dashQuickProfilesTitle: string;
  dashInfraSummaryTitle: string;
  dashFreshnessSummaryTitle: string;
  dashAssetsTitle: string;
  dashRecentNoticesTitle: string;
  dashRecentJourneysTitle: string;
  dashEmptyJourneys: string;
  dashCaregiverAccessTitle: string;
  dashCaregiverAccessDesc: string;
  dashOpenCaregiverCard: string;
  dashNoActiveCaregiver: string;
  dashEmptyNotices: string;
  dashLoadError: string;
  dashFreshLabel: string;
  dashStaleLabel: string;
  dashExpiredUnknownLabel: string;
  dashPhysicalSurveyLabel: string;

  // Journey Planner
  plannerSubtitle: string;
  routingModeLabel: string;
  routingModeStrict: string;
  routingModeUncertain: string;
  softPreferencesTitle: string;
  whyThisRouteTitle: string;
  facilitiesUsedLabel: string;
  inspectOnMap: string;
  noRouteBlockingTitle: string;
  noRouteUnknownInfo: string;
  noRouteAssistanceTitle: string;
  costBreakdownTitle: string;
  excludedPathwaysTitle: string;
  generateShareCard: string;

  // Explorer & Inspector
  explorerSubtitle: string;
  inspectorPlaceholder: string;
  inspectorSelectPrompt: string;
  inspectorStatusExplanation: string;
  legendTitle: string;

  // Incident Reporting
  incidentSubtitle: string;
  incidentLifecycleTitle: string;
  incidentObservedAtLabel: string;
  incidentVoiceBtn: string;
  incidentVoiceListening: string;
  incidentAiParseBtn: string;
  incidentLogTitle: string;

  // Admin Console
  adminTitle: string;
  adminAuthTitle: string;
  adminAuthDesc: string;
  adminSignInDemo: string;
  adminSignOut: string;
  adminTabIncidents: string;
  adminTabVerification: string;
  adminTabSurvey: string;
  adminTabAudit: string;
  adminUnauthorized: string;

  // Analytics
  analyticsTitle: string;
  analyticsSubtitle: string;
  analyticsTotalIncidents: string;
  analyticsAvgReview: string;
  analyticsAvgResolution: string;
  analyticsMeasuredPathways: string;
  analyticsEmptyIncidents: string;

  // AI Assistant
  aiTitle: string;
  aiSubtitle: string;
  aiUnavailableTitle: string;
  aiPrefSectionTitle: string;
  aiSignageSectionTitle: string;
  aiVoiceSectionTitle: string;
  aiAssistSectionTitle: string;
  aiAdvisoryNote: string;

  // Caregiver Card
  caregiverSubtitle: string;
  caregiverRefreshLive: string;
  caregiverRevokeLink: string;
  caregiverRevokedBanner: string;
  caregiverUnavailable: string;
  caregiverPathwayHeading: string;
}

export const TRANSLATIONS: Record<SupportedLanguage, TranslationStrings> = {
  en: {
    appName: 'WayScout',
    tagline: 'Know Before You Go. Move With Confidence.',
    skipToContent: 'Skip to main content',
    activeStationLabel: 'Active Station',
    toggleNavMenu: 'Toggle navigation menu',
    footerTagline: 'WayScout — Accessibility Intelligence Platform • Metro Decryptors (WCAG 2.2 AA Target)',
    footerGuarantee: 'Verification, Freshness & Constraints are always enforced server-side.',
    dismiss: 'Dismiss',
    retry: 'Retry',
    loadingLabel: 'Loading…',
    navDashboard: 'Dashboard',
    navPlanner: 'Journey Planner',
    navExplorer: 'Station Explorer',
    navReport: 'Report Issue',
    navAssistant: 'AI Assist',
    navAdmin: 'Admin Console',
    navAnalytics: 'Analytics',
    planAccessibleRoute: 'Plan Accessible Route',
    originLabel: 'Origin (Entry / Location)',
    destinationLabel: 'Destination (Platform / Exit)',
    mobilityProfileLabel: 'Mobility Profile',
    profileWheelchair: 'Wheelchair User',
    profileElderly: 'Elderly Commuter',
    profileLowVision: 'Low Vision',
    profileStroller: 'Stroller / Caregiver',
    profileGeneral: 'General Commuter',
    profileCustom: 'Custom Constraints',
    hardConstraintsTitle: 'Hard Accessibility Constraints (Enforced Before Ranking)',
    requireStepFree: 'Require strictly step-free pathway',
    noRouteTitle: 'No Verified Accessible Alternative Found',
    verifiedRouteTitle: 'Verified Accessible Route Found',
    uncertainRouteTitle: 'Accessible Route Found (With Disclosed Uncertainty)',
    offlineBannerTitle: 'Offline Mode — Showing Cached Last Route (Potentially Stale)',
    offlineLimitationsTitle: 'Offline Mode Limitations',
    offlineWorksList:
      'Available offline: Last saved route steps and cached station pathway topology.',
    offlineUnavailableList:
      'Unavailable offline: Live lift/ramp operational checks, new route calculation, incident submission, admin approvals, AI assistant, and live caregiver QR revalidation.',
    submitIncident: 'Submit Accessibility Report',
    stationExplorerTitle: 'Floor-Aware Station Pathway Explorer',
    infrastructureInspectorTitle: 'Infrastructure Inspector',
    caregiverCardTitle: 'Caregiver Journey Card',
    simulatedDataLabel: 'SIMULATED DATA',

    statusVerified: 'VERIFIED & FRESH',
    statusStale: 'STALE / UNCERTAIN',
    statusUnverified: 'UNVERIFIED / UNKNOWN',
    statusReportedDown: 'REPORTED DOWN (Pending Review)',
    statusConfirmedUnavailable: 'CONFIRMED UNAVAILABLE',
    dimVerification: 'Verification',
    dimFreshness: 'Freshness',
    dimOperational: 'Operational',

    dashBadge: 'Accessibility Intelligence & Verified Journey Planning',
    dashSubtitle:
      'Verify step-free pathways, check live infrastructure freshness and approved disruptions, and plan journeys tailored to wheelchair, elderly, low-vision, and stroller mobility needs.',
    dashQuickProfilesTitle: 'Quick Journey Start by Mobility Profile',
    dashInfraSummaryTitle: 'Infrastructure Status & Verification Coverage',
    dashFreshnessSummaryTitle: 'Data Freshness & Field Survey Status',
    dashAssetsTitle: 'Station Accessibility Assets',
    dashRecentNoticesTitle: 'Recent Service & Citizen Notices',
    dashRecentJourneysTitle: 'Recent Planned Journeys',
    dashEmptyJourneys: 'No recent planned journeys recorded for this station yet.',
    dashCaregiverAccessTitle: 'Caregiver Journey Access',
    dashCaregiverAccessDesc:
      'Share a live tokenized journey card from the Journey Planner so caregivers can see real-time disruption revalidation.',
    dashOpenCaregiverCard: 'Open Planner to Generate Card',
    dashNoActiveCaregiver: 'No active journey planned in this session yet.',
    dashEmptyNotices: 'No citizen or operator incident notices recorded for this station yet.',
    dashLoadError: 'Unable to load station data from backend.',
    dashFreshLabel: 'Fresh (Within TTL)',
    dashStaleLabel: 'Stale (Past TTL)',
    dashExpiredUnknownLabel: 'Expired / Unknown Timestamp',
    dashPhysicalSurveyLabel: 'Physically Surveyed Assets',

    plannerSubtitle:
      'Constraint-first NetworkX + Dijkstra accessibility routing. Hard requirements always override distance.',
    routingModeLabel: 'Verification & Uncertainty Handling',
    routingModeStrict: 'Strict Verified-Accessible Only (reject unknown critical attributes)',
    routingModeUncertain: 'Allow Unknown Critical Attributes (with explicit uncertainty disclosure)',
    softPreferencesTitle: 'Soft Accessibility Preferences (Weighted After Constraints)',
    whyThisRouteTitle: 'Why This Route?',
    facilitiesUsedLabel: 'Facilities Used',
    inspectOnMap: 'Inspect Route on Station Map',
    noRouteBlockingTitle: 'Blocking Infrastructure & Failed Constraints',
    noRouteUnknownInfo: 'Remaining Unknown Infrastructure Information',
    noRouteAssistanceTitle: 'Station Staff Assistance Guidance',
    costBreakdownTitle: 'Explainable Route Cost Breakdown',
    excludedPathwaysTitle: 'Excluded Pathways — Why incompatible paths were blocked',
    generateShareCard: 'Generate Share Card',

    explorerSubtitle:
      'Indoor floor-plan coordinates (not GPS). Click or keyboard-focus any node or pathway edge to inspect measurements, verification, and freshness.',
    inspectorPlaceholder:
      'Select any node, pathway edge, or facility on the indoor pathway graph to inspect measurements, provenance, verification, freshness TTL, and status transition history.',
    inspectorSelectPrompt: 'No element selected yet',
    inspectorStatusExplanation:
      'Verification, Freshness, and Operational state are tracked independently: a pending citizen report raises REPORTED_DOWN without revoking VERIFIED status until an authorized verifier approves it.',
    legendTitle: 'Pathway & Asset Legend',

    incidentSubtitle:
      'Reports enter the verification queue (SUBMITTED → CORROBORATED → ADMIN REVIEW). A single unverified citizen report displays a warning badge but never automatically alters confirmed status or reroutes commuters.',
    incidentLifecycleTitle: 'Report Governance Lifecycle',
    incidentObservedAtLabel: 'Observed Timestamp (Optional)',
    incidentVoiceBtn: 'Voice Input',
    incidentVoiceListening: 'Listening…',
    incidentAiParseBtn: 'Parse Transcript with AI (Optional)',
    incidentLogTitle: 'Station Incident Log & Pipeline Status',

    adminTitle: 'WayScout Administration Console',
    adminAuthTitle: 'Admin & Verifier Authentication',
    adminAuthDesc:
      'Administrative approvals, station survey editing, and asset verification require authenticated role authorization. In development mode (AUTH_MODE=demo), sign in with a local demo account.',
    adminSignInDemo: 'Sign In (Dev Demo Auth)',
    adminSignOut: 'Sign Out',
    adminTabIncidents: 'Incident Review Queue',
    adminTabVerification: 'Asset Verification & TTL',
    adminTabSurvey: 'Station Survey & Graph Tools',
    adminTabAudit: 'Audit History',
    adminUnauthorized:
      'Your signed-in role does not have permission for this action (requires ADMIN or VERIFIER).',

    analyticsTitle: 'Authority Accessibility Analytics',
    analyticsSubtitle:
      'Evidence-backed metrics computed directly from persisted incident timestamps, verification records, and survey coverage.',
    analyticsTotalIncidents: 'Total Incidents',
    analyticsAvgReview: 'Avg Time to Review',
    analyticsAvgResolution: 'Avg Time to Resolution',
    analyticsMeasuredPathways: 'Measured Pathways',
    analyticsEmptyIncidents:
      'No incidents recorded yet. Submit a simulated or real report to inspect distribution.',

    aiTitle: 'Gemini Assistive Layer (Advisory Only)',
    aiSubtitle:
      'Gemini translates natural language preferences, reads station signage for user confirmation, parses voice transcripts, and explains verified routes in English, Hindi, and Marathi.',
    aiUnavailableTitle: 'AI Service Unavailable',
    aiPrefSectionTitle: '1. Natural-Language Mobility Preferences',
    aiSignageSectionTitle: '2. Station Signage Photo Interpretation',
    aiVoiceSectionTitle: '3. Voice Report Transcript Parsing',
    aiAssistSectionTitle: '4. Multilingual Assistive Summary',
    aiAdvisoryNote:
      'Gemini never modifies verified infrastructure or overrides deterministic routing constraints.',

    caregiverSubtitle: 'Live Caregiver Journey Card',
    caregiverRefreshLive: 'Refresh Live State',
    caregiverRevokeLink: 'Revoke Link',
    caregiverRevokedBanner:
      'This caregiver journey link has been revoked and is no longer active for live sharing.',
    caregiverUnavailable: 'Caregiver Card Unavailable',
    caregiverPathwayHeading: 'Ordered Accessible Pathway',
  },
  hi: {
    appName: 'WayScout',
    tagline: 'जाने से पहले जानें। आत्मविश्वास से यात्रा करें।',
    skipToContent: 'मुख्य सामग्री पर जाएं',
    activeStationLabel: 'सक्रिय स्टेशन',
    toggleNavMenu: 'नेविगेशन मेनू खोलें या बंद करें',
    footerTagline: 'WayScout — सुगम्यता बुद्धिमत्ता मंच • Metro Decryptors (WCAG 2.2 AA लक्ष्य)',
    footerGuarantee: 'सत्यापन, डेटा ताज़गी और सुगम्यता नियम हमेशा सर्वर पर लागू होते हैं।',
    dismiss: 'बंद करें',
    retry: 'पुनः प्रयास करें',
    loadingLabel: 'लोड हो रहा है…',
    navDashboard: 'डैशबोर्ड',
    navPlanner: 'यात्रा योजनाकार',
    navExplorer: 'स्टेशन मानचित्र',
    navReport: 'समस्या रिपोर्ट',
    navAssistant: 'एआई सहायक',
    navAdmin: 'प्रशासन कंसोल',
    navAnalytics: 'विश्लेषण',
    planAccessibleRoute: 'सुगम मार्ग खोजें',
    originLabel: 'प्रारंभिक स्थान',
    destinationLabel: 'गंतव्य (प्लेटफ़ॉर्म / निकास)',
    mobilityProfileLabel: 'सुगम्यता प्रोफ़ाइल',
    profileWheelchair: 'व्हीलचेयर उपयोगकर्ता',
    profileElderly: 'वरिष्ठ नागरिक',
    profileLowVision: 'कम दृष्टि',
    profileStroller: 'बेबी स्ट्रोलर / देखभालकर्ता',
    profileGeneral: 'सामान्य यात्री',
    profileCustom: 'कस्टम नियम',
    hardConstraintsTitle: 'अनिवार्य सुगम्यता नियम (रैंकिंग से पहले लागू)',
    requireStepFree: 'केवल बिना सीढ़ियों वाला मार्ग अनिवार्य',
    noRouteTitle: 'कोई सत्यापित सुगम वैकल्पिक मार्ग नहीं मिला',
    verifiedRouteTitle: 'सत्यापित सुगम मार्ग उपलब्ध है',
    uncertainRouteTitle: 'सुगम मार्ग मिला (अनिश्चितता के साथ)',
    offlineBannerTitle: 'ऑफ़लाइन मोड — अंतिम सहेजा गया मार्ग (लाइव स्थिति सत्यापित नहीं)',
    offlineLimitationsTitle: 'ऑफ़लाइन मोड सीमाएँ',
    offlineWorksList:
      'ऑफ़लाइन उपलब्ध: अंतिम सहेजे गए मार्ग के चरण और सहेजा गया स्टेशन पथ मानचित्र।',
    offlineUnavailableList:
      'ऑफ़लाइन अनुपलब्ध: लिफ़्ट/रैंप की लाइव स्थिति, नया मार्ग खोजना, रिपोर्ट भेजना, प्रशासन स्वीकृति, एआई सहायक, और लाइव क्यूआर अपडेट।',
    submitIncident: 'सुगम्यता समस्या रिपोर्ट करें',
    stationExplorerTitle: 'मंज़िल-आधारित स्टेशन पथ अन्वेषक',
    infrastructureInspectorTitle: 'अवसंरचना निरीक्षक',
    caregiverCardTitle: 'देखभालकर्ता यात्रा कार्ड',
    simulatedDataLabel: 'कृत्रिम डेमो डेटा',

    statusVerified: 'सत्यापित एवं ताज़ा',
    statusStale: 'पुराना / अनिश्चित',
    statusUnverified: 'असत्यापित / अज्ञात',
    statusReportedDown: 'खराबी रिपोर्ट की गई (समीक्षा लंबित)',
    statusConfirmedUnavailable: 'पुष्ट अनुपलब्ध',
    dimVerification: 'सत्यापन',
    dimFreshness: 'ताज़गी',
    dimOperational: 'संचालन स्थिति',

    dashBadge: 'सुगम्यता बुद्धिमत्ता और सत्यापित यात्रा योजना',
    dashSubtitle:
      'बिना सीढ़ियों वाले मार्ग सत्यापित करें, बुनियादी ढाँचे की ताज़गी और स्वीकृत बाधाओं की जाँच करें, और व्हीलचेयर, वरिष्ठ, कम दृष्टि और स्ट्रोलर आवश्यकताओं के अनुसार यात्रा की योजना बनाएं।',
    dashQuickProfilesTitle: 'सुगम्यता प्रोफ़ाइल द्वारा त्वरित यात्रा प्रारंभ',
    dashInfraSummaryTitle: 'अवसंरचना स्थिति और सत्यापन कवरेज',
    dashFreshnessSummaryTitle: 'डेटा ताज़गी और फ़ील्ड सर्वेक्षण स्थिति',
    dashAssetsTitle: 'स्टेशन सुगम्यता सुविधाएँ',
    dashRecentNoticesTitle: 'हाल की सेवा और नागरिक सूचनाएँ',
    dashRecentJourneysTitle: 'हाल की नियोजित यात्राएँ',
    dashEmptyJourneys: 'इस स्टेशन के लिए अभी तक कोई नियोजित यात्रा दर्ज नहीं है।',
    dashCaregiverAccessTitle: 'देखभालकर्ता यात्रा साझा करें',
    dashCaregiverAccessDesc:
      'यात्रा योजनाकार से लाइव टोकन कार्ड बनाएं ताकि देखभालकर्ता वास्तविक समय में मार्ग अद्यतन देख सकें।',
    dashOpenCaregiverCard: 'कार्ड बनाने के लिए योजनाकार खोलें',
    dashNoActiveCaregiver: 'इस सत्र में अभी तक कोई सक्रिय यात्रा योजना नहीं बनाई गई है।',
    dashEmptyNotices: 'इस स्टेशन के लिए अभी तक कोई घटना सूचना दर्ज नहीं है।',
    dashLoadError: 'बैकएंड से स्टेशन डेटा लोड करने में असमर्थ।',
    dashFreshLabel: 'ताज़ा (TTL के भीतर)',
    dashStaleLabel: 'पुराना (TTL समाप्त)',
    dashExpiredUnknownLabel: 'समय-सीमा अज्ञात',
    dashPhysicalSurveyLabel: 'भौतिक रूप से सर्वेक्षित सुविधाएँ',

    plannerSubtitle:
      'नियम-प्रथम NetworkX + Dijkstra सुगम्यता रूटिंग। अनिवार्य शर्तें हमेशा दूरी से ऊपर होती हैं।',
    routingModeLabel: 'सत्यापन और अनिश्चितता प्रबंधन',
    routingModeStrict: 'केवल सख्त सत्यापित-सुगम मार्ग (अज्ञात महत्वपूर्ण डेटा अस्वीकार करें)',
    routingModeUncertain: 'अज्ञात महत्वपूर्ण डेटा की अनुमति दें (स्पष्ट चेतावनी के साथ)',
    softPreferencesTitle: 'अतिरिक्त प्राथमिकताएँ (अनिवार्य शर्तों के बाद लागू)',
    whyThisRouteTitle: 'यह मार्ग क्यों चुना गया?',
    facilitiesUsedLabel: 'उपयोग की गई सुविधाएँ',
    inspectOnMap: 'स्टेशन मानचित्र पर मार्ग देखें',
    noRouteBlockingTitle: 'अवरोधक सुविधाएँ और विफल शर्तें',
    noRouteUnknownInfo: 'अज्ञात अवसंरचना जानकारी',
    noRouteAssistanceTitle: 'स्टेशन कर्मचारी सहायता मार्गदर्शन',
    costBreakdownTitle: 'व्याख्यात्मक मार्ग लागत विवरण',
    excludedPathwaysTitle: 'हटाए गए मार्ग — असंगत रास्ते क्यों छोड़े गए',
    generateShareCard: 'शेयर कार्ड बनाएं',

    explorerSubtitle:
      'इनडोर फ़्लोर-प्लान निर्देशांक (GPS नहीं)। माप, सत्यापन और ताज़गी देखने के लिए किसी भी नोड या पथ पर क्लिक करें।',
    inspectorPlaceholder:
      'माप, स्रोत, सत्यापन, ताज़गी TTL और स्थिति इतिहास देखने के लिए मानचित्र पर किसी भी नोड, पथ या सुविधा का चयन करें।',
    inspectorSelectPrompt: 'अभी कोई तत्व चयनित नहीं है',
    inspectorStatusExplanation:
      'सत्यापन, ताज़गी और संचालन स्थिति स्वतंत्र रूप से प्रबंधित होती हैं: एक नागरिक रिपोर्ट बिना प्रशासनिक स्वीकृति के सत्यापित स्थिति नहीं बदलती।',
    legendTitle: 'मार्ग और सुविधा संकेत',

    incidentSubtitle:
      'रिपोर्ट सत्यापन कतार (SUBMITTED → CORROBORATED → ADMIN REVIEW) में जाती है। एक नागरिक रिपोर्ट चेतावनी दिखाती है पर अपने आप पुष्टि या मार्ग नहीं बदलती।',
    incidentLifecycleTitle: 'रिपोर्ट समीक्षा प्रक्रिया',
    incidentObservedAtLabel: 'अवलोकन समय (वैकल्पिक)',
    incidentVoiceBtn: 'वॉयस इनपुट',
    incidentVoiceListening: 'सुन रहा है…',
    incidentAiParseBtn: 'एआई से विवरण भरें (वैकल्पिक)',
    incidentLogTitle: 'स्टेशन घटना लॉग और स्थिति',

    adminTitle: 'WayScout प्रशासन कंसोल',
    adminAuthTitle: 'प्रशासक एवं सत्यापनकर्ता लॉगिन',
    adminAuthDesc:
      'घटना स्वीकृति, सर्वेक्षण संपादन और सुविधा सत्यापन के लिए अधिकृत लॉगिन आवश्यक है। विकास मोड (AUTH_MODE=demo) में स्थानीय डेमो खाते से साइन इन करें।',
    adminSignInDemo: 'साइन इन करें (डेमो प्रमाणीकरण)',
    adminSignOut: 'साइन आउट',
    adminTabIncidents: 'घटना समीक्षा कतार',
    adminTabVerification: 'सुविधा सत्यापन और TTL',
    adminTabSurvey: 'स्टेशन सर्वेक्षण और ग्राफ़ उपकरण',
    adminTabAudit: 'ऑडिट इतिहास',
    adminUnauthorized:
      'आपकी लॉगिन भूमिका के पास इस कार्य की अनुमति नहीं है (ADMIN या VERIFIER आवश्यक)।',

    analyticsTitle: 'प्राधिकरण सुगम्यता विश्लेषण',
    analyticsSubtitle:
      'दर्ज घटना समय-चिह्न, सत्यापन रिकॉर्ड और सर्वेक्षण कवरेज से सीधे गणना किए गए साक्ष्य-आधारित आंकड़े।',
    analyticsTotalIncidents: 'कुल घटनाएँ',
    analyticsAvgReview: 'औसत समीक्षा समय',
    analyticsAvgResolution: 'औसत समाधान समय',
    analyticsMeasuredPathways: 'मापे गए मार्ग',
    analyticsEmptyIncidents: 'अभी तक कोई घटना दर्ज नहीं हुई है।',

    aiTitle: 'जेमिनी सहायक परत (केवल सलाह के लिए)',
    aiSubtitle:
      'जेमिनी प्राकृतिक भाषा की प्राथमिकताओं को समझता है, पुष्टि के लिए स्टेशन साइनबोर्ड पढ़ता है, वॉयस ट्रांसक्रिप्ट पार्स करता है, और अंग्रेजी, हिंदी व मराठी में मार्गदर्शन देता है।',
    aiUnavailableTitle: 'एआई सेवा अनुपलब्ध',
    aiPrefSectionTitle: '1. प्राकृतिक-भाषा सुगम्यता प्राथमिकताएँ',
    aiSignageSectionTitle: '2. स्टेशन साइनबोर्ड फ़ोटो व्याख्या',
    aiVoiceSectionTitle: '3. वॉयस रिपोर्ट ट्रांसक्रिप्ट विश्लेषण',
    aiAssistSectionTitle: '4. बहुभाषी सहायक सारांश',
    aiAdvisoryNote:
      'जेमिनी कभी भी सत्यापित अवसंरचना को संशोधित नहीं करता और न ही रूटिंग नियमों को बदलता है।',

    caregiverSubtitle: 'लाइव देखभालकर्ता यात्रा कार्ड',
    caregiverRefreshLive: 'लाइव स्थिति ताज़ा करें',
    caregiverRevokeLink: 'लिंक रद्द करें',
    caregiverRevokedBanner: 'यह देखभालकर्ता यात्रा लिंक रद्द कर दिया गया है और अब सक्रिय नहीं है।',
    caregiverUnavailable: 'देखभालकर्ता कार्ड अनुपलब्ध',
    caregiverPathwayHeading: 'क्रमबद्ध सुगम मार्ग',
  },
  mr: {
    appName: 'WayScout',
    tagline: 'निघण्यापूर्वी जाणून घ्या. आत्मविश्वासाने प्रवास करा.',
    skipToContent: 'मुख्य मजकुराकडे जा',
    activeStationLabel: 'निवडलेले स्थानक',
    toggleNavMenu: 'नेव्हिगेशन मेनू उघडा किंवा बंद करा',
    footerTagline: 'WayScout — सुलभता बुद्धिमत्ता व्यासपीठ • Metro Decryptors (WCAG 2.2 AA लक्ष्य)',
    footerGuarantee: 'पडताळणी, ताजेपणा आणि सुलभता अटी नेहमी सर्व्हरवर लागू केल्या जातात.',
    dismiss: 'बंद करा',
    retry: 'पुन्हा प्रयत्न करा',
    loadingLabel: 'लोड होत आहे…',
    navDashboard: 'डॅशबोर्ड',
    navPlanner: 'प्रवास नियोजक',
    navExplorer: 'स्थानक नकाशा',
    navReport: 'तक्रार नोंदवा',
    navAssistant: 'AI सहाय्यक',
    navAdmin: 'प्रशासन कंसोल',
    navAnalytics: 'विश्लेषण',
    planAccessibleRoute: 'सुलभ मार्ग शोधा',
    originLabel: 'सुरुवातीचे ठिकाण',
    destinationLabel: 'गंतव्य (प्लॅटफॉर्म / बाहेर पडण्याचा मार्ग)',
    mobilityProfileLabel: 'सुलभता प्रोफाइल',
    profileWheelchair: 'व्हीलचेअर वापरकर्ता',
    profileElderly: 'ज्येष्ठ नागरिक',
    profileLowVision: 'कमी दृष्टी',
    profileStroller: 'स्ट्रोलर / काळजीवाहू',
    profileGeneral: 'सामान्य प्रवासी',
    profileCustom: 'सानुकूल अटी',
    hardConstraintsTitle: 'कठोर सुलभता अटी (रँकिंगपूर्वी लागू)',
    requireStepFree: 'फक्त पायऱ्यांशिवाय मार्ग आवश्यक',
    noRouteTitle: 'कोणताही सत्यापित सुलभ पर्यायी मार्ग सापडला नाही',
    verifiedRouteTitle: 'सत्यापित सुलभ मार्ग सापडला',
    uncertainRouteTitle: 'सुलभ मार्ग सापडला (अनिश्चिततेसह)',
    offlineBannerTitle: 'ऑफलाइन मोड — शेवटचा जतन केलेला मार्ग (थेट स्थिती सत्यापित नाही)',
    offlineLimitationsTitle: 'ऑफलाइन मोड मर्यादा',
    offlineWorksList:
      'ऑफलाइन उपलब्ध: शेवटच्या जतन केलेल्या मार्गाचे टप्पे आणि जतन केलेला स्थानक नकाशा.',
    offlineUnavailableList:
      'ऑफलाइन अनुपलब्ध: लिफ्ट/रॅम्पची थेट स्थिती, नवीन मार्ग शोधणे, तक्रार नोंदवणे, प्रशासन मंजुरी, AI सहाय्यक आणि थेट QR अद्यतन.',
    submitIncident: 'सुलभता समस्या नोंदवा',
    stationExplorerTitle: 'मजल्यानुसार स्थानक मार्ग नकाशा',
    infrastructureInspectorTitle: 'पायाभूत सुविधा तपासणी',
    caregiverCardTitle: 'काळजीवाहू प्रवास कार्ड',
    simulatedDataLabel: 'सिम्युलेटेड डेमो डेटा',

    statusVerified: 'सत्यापित आणि ताजे',
    statusStale: 'जुने / अनिश्चित',
    statusUnverified: 'असत्यापित / अज्ञात',
    statusReportedDown: 'बिघाड नोंदवला (तपासणी प्रलंबित)',
    statusConfirmedUnavailable: 'पुष्ट अनुपलब्ध',
    dimVerification: 'पडताळणी',
    dimFreshness: 'ताजेपणा',
    dimOperational: 'कार्यरत स्थिती',

    dashBadge: 'सुलभता बुद्धिमत्ता आणि सत्यापित प्रवास नियोजन',
    dashSubtitle:
      'पायऱ्यांशिवाय मार्ग तपासा, पायाभूत सुविधांचा ताजेपणा आणि मंजूर अडथळे पहा, आणि व्हीलचेअर, ज्येष्ठ नागरिक, कमी दृष्टी आणि स्ट्रोलर गरजांनुसार प्रवासाचे नियोजन करा.',
    dashQuickProfilesTitle: 'सुलभता प्रोफाइलनुसार जलद प्रवास सुरू करा',
    dashInfraSummaryTitle: 'पायाभूत सुविधा स्थिती आणि पडताळणी व्याप्ती',
    dashFreshnessSummaryTitle: 'डेटा ताजेपणा आणि क्षेत्रीय सर्वेक्षण स्थिती',
    dashAssetsTitle: 'स्थानक सुलभता सुविधा',
    dashRecentNoticesTitle: 'अलीकडील सेवा आणि नागरिक सूचना',
    dashRecentJourneysTitle: 'अलीकडील नियोजित प्रवास',
    dashEmptyJourneys: 'या स्थानकासाठी अद्याप कोणताही नियोजित प्रवास नोंदवलेला नाही.',
    dashCaregiverAccessTitle: 'काळजीवाहू प्रवास प्रवेश',
    dashCaregiverAccessDesc:
      'प्रवास नियोजकातून थेट टोकन कार्ड तयार करा जेणेकरून काळजीवाहू रिअल-टाइम बदल पाहू शकतील.',
    dashOpenCaregiverCard: 'कार्ड तयार करण्यासाठी नियोजक उघडा',
    dashNoActiveCaregiver: 'या सत्रात अद्याप कोणताही सक्रिय प्रवास नियोजित केलेला नाही.',
    dashEmptyNotices: 'या स्थानकासाठी अद्याप कोणत्याही तक्रारी किंवा सूचना नोंदवलेल्या नाहीत.',
    dashLoadError: 'बॅकएंडवरून स्थानक डेटा लोड करता आला नाही.',
    dashFreshLabel: 'ताजे (TTL अंतर्गत)',
    dashStaleLabel: 'जुने (TTL संपले)',
    dashExpiredUnknownLabel: 'वेळ नोंद अज्ञात',
    dashPhysicalSurveyLabel: 'प्रत्यक्ष सर्वेक्षित सुविधा',

    plannerSubtitle:
      'अटी-प्रथम NetworkX + Dijkstra सुलभता मार्गन. कठोर अटी नेहमी अंतरापेक्षा प्राधान्य मिळवतात.',
    routingModeLabel: 'पडताळणी आणि अनिश्चितता हाताळणी',
    routingModeStrict: 'फक्त कठोर सत्यापित-सुलभ मार्ग (अज्ञात महत्त्वाची माहिती नाकारा)',
    routingModeUncertain: 'अज्ञात महत्त्वाच्या माहितीस अनुमती द्या (स्पष्ट इशाऱ्यासह)',
    softPreferencesTitle: 'प्राधान्ये (कठोर अटींनंतर लागू)',
    whyThisRouteTitle: 'हा मार्ग का निवडला?',
    facilitiesUsedLabel: 'वापरलेल्या सुविधा',
    inspectOnMap: 'स्थानक नकाशावर मार्ग पहा',
    noRouteBlockingTitle: 'अडथळा निर्माण करणाऱ्या सुविधा आणि अपयशी अटी',
    noRouteUnknownInfo: 'अज्ञात पायाभूत सुविधा माहिती',
    noRouteAssistanceTitle: 'स्थानक कर्मचारी मदत मार्गदर्शन',
    costBreakdownTitle: 'स्पष्ट मार्ग खर्च तपशील',
    excludedPathwaysTitle: 'वगळलेले मार्ग — अयोग्य मार्ग का नाकारले गेले',
    generateShareCard: 'शेअर कार्ड तयार करा',

    explorerSubtitle:
      'इनडोअर मजला नकाशा निर्देशांक (GPS नाही). मोजमाप, पडताळणी आणि ताजेपणा पाहण्यासाठी कोणत्याही नोडवर किंवा मार्गावर क्लिक करा.',
    inspectorPlaceholder:
      'मोजमाप, स्रोत, पडताळणी, ताजेपणा TTL आणि स्थिती इतिहास पाहण्यासाठी नकाशावरील नोड, मार्ग किंवा सुविधा निवडा.',
    inspectorSelectPrompt: 'अद्याप कोणताही घटक निवडलेला नाही',
    inspectorStatusExplanation:
      'पडताळणी, ताजेपणा आणि कार्यरत स्थिती स्वतंत्रपणे राखल्या जातात: एका नागरिक तक्रारीने अधिकृत मंजुरीशिवाय सत्यापित स्थिती बदलत नाही.',
    legendTitle: 'मार्ग आणि सुविधा संकेतावली',

    incidentSubtitle:
      'तक्रारी पडताळणी रांगेत (SUBMITTED → CORROBORATED → ADMIN REVIEW) जातात. एकट्या तक्रारीमुळे फक्त इशारा दिसतो, परंतु पुष्ट स्थिती किंवा मार्ग आपोआप बदलत नाही.',
    incidentLifecycleTitle: 'तक्रार पडताळणी प्रक्रिया',
    incidentObservedAtLabel: 'निरीक्षण वेळ (ऐच्छिक)',
    incidentVoiceBtn: 'आवाजाद्वारे नोंदवा',
    incidentVoiceListening: 'ऐकत आहे…',
    incidentAiParseBtn: 'AI ने मजकूर भरा (ऐच्छिक)',
    incidentLogTitle: 'स्थानक तक्रार नोंद आणि स्थिती',

    adminTitle: 'WayScout प्रशासन कंसोल',
    adminAuthTitle: 'प्रशासक आणि पडताळणी अधिकारी लॉगिन',
    adminAuthDesc:
      'तक्रार मंजुरी, सर्वेक्षण संपादन आणि सुविधा पडताळणीसाठी अधिकृत लॉगिन आवश्यक आहे. विकास मोडमध्ये (AUTH_MODE=demo) स्थानिक डेमो खात्याने साइन इन करा.',
    adminSignInDemo: 'साइन इन करा (डेमो प्रमाणीकरण)',
    adminSignOut: 'साइन आउट',
    adminTabIncidents: 'तक्रार तपासणी रांग',
    adminTabVerification: 'सुविधा पडताळणी आणि TTL',
    adminTabSurvey: 'स्थानक सर्वेक्षण आणि ग्राफ साधने',
    adminTabAudit: 'ऑडिट इतिहास',
    adminUnauthorized:
      'तुमच्या लॉगिन भूमिकेला या क्रियेची परवानगी नाही (ADMIN किंवा VERIFIER आवश्यक).',

    analyticsTitle: 'प्राधिकरण सुलभता विश्लेषण',
    analyticsSubtitle:
      'नोंदवलेल्या तक्रार वेळा, पडताळणी नोंदी आणि सर्वेक्षण व्याप्तीवरून थेट मोजलेले पुरावा-आधारित निष्कर्ष.',
    analyticsTotalIncidents: 'एकूण तक्रारी',
    analyticsAvgReview: 'सरासरी तपासणी वेळ',
    analyticsAvgResolution: 'सरासरी निराकरण वेळ',
    analyticsMeasuredPathways: 'मोजलेले मार्ग',
    analyticsEmptyIncidents: 'अद्याप कोणत्याही तक्रारी नोंदवलेल्या नाहीत.',

    aiTitle: 'जेमिनी सहाय्यक स्तर (केवळ मार्गदर्शनासाठी)',
    aiSubtitle:
      'जेमिनी नैसर्गिक भाषेतील प्राधान्ये समजते, वापरकर्त्याच्या पुष्टीसाठी स्थानक फलक वाचते, आवाज नोंदी विश्लेषित करते आणि इंग्रजी, हिंदी व मराठीत मार्गदर्शन करते.',
    aiUnavailableTitle: 'AI सेवा अनुपलब्ध',
    aiPrefSectionTitle: '1. नैसर्गिक-भाषा सुलभता प्राधान्ये',
    aiSignageSectionTitle: '2. स्थानक फलक छायाचित्र अर्थविश्लेषण',
    aiVoiceSectionTitle: '3. आवाज तक्रार मजकूर विश्लेषण',
    aiAssistSectionTitle: '4. बहुभाषिक सहाय्यक सारांश',
    aiAdvisoryNote:
      'जेमिनी कधीही सत्यापित पायाभूत सुविधा बदलत नाही किंवा मार्गन अटींवर मात करत नाही.',

    caregiverSubtitle: 'थेट काळजीवाहू प्रवास कार्ड',
    caregiverRefreshLive: 'थेट स्थिती ताजी करा',
    caregiverRevokeLink: 'लिंक रद्द करा',
    caregiverRevokedBanner: 'ही काळजीवाहू प्रवास लिंक रद्द करण्यात आली आहे आणि ती यापुढे सक्रिय नाही.',
    caregiverUnavailable: 'काळजीवाहू कार्ड उपलब्ध नाही',
    caregiverPathwayHeading: 'क्रमबद्ध सुलभ मार्ग',
  },
};

export function getCombinedStatusLabel(
  status: CombinedAssetStatus,
  t: TranslationStrings
): string {
  switch (status) {
    case 'VERIFIED':
      return t.statusVerified;
    case 'STALE':
      return t.statusStale;
    case 'UNVERIFIED':
      return t.statusUnverified;
    case 'REPORTED_DOWN':
      return t.statusReportedDown;
    case 'CONFIRMED_UNAVAILABLE':
      return t.statusConfirmedUnavailable;
    default:
      return t.statusUnverified;
  }
}
