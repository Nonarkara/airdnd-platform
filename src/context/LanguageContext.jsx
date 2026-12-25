/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from 'react';
import { LANGUAGES } from '../text/site';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(
    () => localStorage.getItem('sabai_lang') || 'en',
  );

  function setAndPersist(lang) {
    setLanguage(lang);
    localStorage.setItem('sabai_lang', lang);
  }

  const activeLanguage = LANGUAGES.some(([code]) => code === language) ? language : 'en';

  useEffect(() => {
    document.documentElement.lang = activeLanguage === 'zh' ? 'zh-Hans' : activeLanguage;
  }, [activeLanguage]);

  return (
    <LanguageContext.Provider value={{ language: activeLanguage, setLanguage: setAndPersist }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
