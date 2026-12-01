/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from 'react';
import { translations } from '../translations';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(
    () => localStorage.getItem('sabai_lang') || 'en',
  );

  function setAndPersist(lang) {
    setLanguage(lang);
    localStorage.setItem('sabai_lang', lang);
  }

  const activeLanguage = Object.hasOwn(translations, language) ? language : 'en';
  const t = translations[activeLanguage];

  useEffect(() => {
    document.documentElement.lang = activeLanguage === 'zh' ? 'zh-Hans' : activeLanguage;
  }, [activeLanguage]);

  return (
    <LanguageContext.Provider value={{ language: activeLanguage, setLanguage: setAndPersist, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
