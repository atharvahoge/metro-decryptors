import type { SupportedLanguage } from '../types/api';

export interface TranslationStrings {
  appName: string;
  tagline: string;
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
  profileCustom: string;
  hardConstraintsTitle: string;
  requireStepFree: string;
  noRouteTitle: string;
  verifiedRouteTitle: string;
  uncertainRouteTitle: string;
  offlineBannerTitle: string;
  submitIncident: string;
  stationExplorerTitle: string;
  infrastructureInspectorTitle: string;
  caregiverCardTitle: string;
  simulatedDataLabel: string;
}

export const TRANSLATIONS: Record<SupportedLanguage, TranslationStrings> = {
  en: {
    appName: 'ACCESS360',
    tagline: 'Know Before You Go. Move With Confidence.',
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
    profileCustom: 'Custom Constraints',
    hardConstraintsTitle: 'Hard Accessibility Constraints (Enforced Before Ranking)',
    requireStepFree: 'Require strictly step-free pathway',
    noRouteTitle: 'No Verified Accessible Alternative Found',
    verifiedRouteTitle: 'Verified Accessible Route Found',
    uncertainRouteTitle: 'Accessible Route Found (With Disclosed Uncertainty)',
    offlineBannerTitle: 'Offline Mode — Showing Cached Last Route (Potentially Stale)',
    submitIncident: 'Submit Accessibility Report',
    stationExplorerTitle: 'Floor-Aware Station Pathway Explorer',
    infrastructureInspectorTitle: 'Infrastructure Inspector',
    caregiverCardTitle: 'Caregiver Journey Card',
    simulatedDataLabel: 'SIMULATED DATA',
  },
  hi: {
    appName: 'ACCESS360',
    tagline: 'जाने से पहले जानें। आत्मविश्वास से यात्रा करें।',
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
    profileCustom: 'कस्टम नियम',
    hardConstraintsTitle: 'अनिवार्य सुगम्यता नियम (रैंकिंग से पहले लागू)',
    requireStepFree: 'केवल बिना सीढ़ियों वाला मार्ग अनिवार्य',
    noRouteTitle: 'कोई सत्यापित सुगम वैकल्पिक मार्ग नहीं मिला',
    verifiedRouteTitle: 'सत्यापित सुगम मार्ग उपलब्ध है',
    uncertainRouteTitle: 'सुगम मार्ग मिला (अनिश्चितता के साथ)',
    offlineBannerTitle: 'ऑफ़लाइन मोड — अंतिम सहेजा गया मार्ग (लाइव स्थिति सत्यापित नहीं)',
    submitIncident: 'सुगम्यता समस्या रिपोर्ट करें',
    stationExplorerTitle: 'मंज़िल-आधारित स्टेशन पथ अन्वेषक',
    infrastructureInspectorTitle: 'अवसंरचना निरीक्षक',
    caregiverCardTitle: 'देखभालकर्ता यात्रा कार्ड',
    simulatedDataLabel: 'कृत्रिम डेमो डेटा',
  },
  mr: {
    appName: 'ACCESS360',
    tagline: 'निघण्यापूर्वी जाणून घ्या. आत्मविश्वासाने प्रवास करा.',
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
    profileCustom: 'सानुकूल अटी',
    hardConstraintsTitle: 'कठोर सुलभता अटी (रँकिंगपूर्वी लागू)',
    requireStepFree: 'फक्त पायऱ्यांशिवाय मार्ग आवश्यक',
    noRouteTitle: 'कोणताही सत्यापित सुलभ पर्यायी मार्ग सापडला नाही',
    verifiedRouteTitle: 'सत्यापित सुलभ मार्ग सापडला',
    uncertainRouteTitle: 'सुलभ मार्ग सापडला (अनिश्चिततेसह)',
    offlineBannerTitle: 'ऑफलाइन मोड — शेवटचा जतन केलेला मार्ग (थेट स्थिती सत्यापित नाही)',
    submitIncident: 'सुलभता समस्या नोंदवा',
    stationExplorerTitle: 'मजल्यानुसार स्थानक मार्ग नकाशा',
    infrastructureInspectorTitle: 'पायाभूत सुविधा तपासणी',
    caregiverCardTitle: 'काळजीवाहू प्रवास कार्ड',
    simulatedDataLabel: 'सिम्युलेटेड डेमो डेटा',
  },
};

