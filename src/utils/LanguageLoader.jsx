import defaultTranslations from '../Translations/English.json';

let activeTranslations = defaultTranslations;

export const getActiveTranslations = () => activeTranslations || defaultTranslations;

const loadLanguage = async (lang) => {
    try {
        let loaded = defaultTranslations;
        switch (lang) {
            case 'English': loaded = defaultTranslations; break;
            case 'Arabic': loaded = (await import('../Translations/Arabic.json')).default; break;
            case 'Chinese (S)': loaded = (await import('../Translations/Chinese (S).json')).default; break;
            case 'Chinese (T)': loaded = (await import('../Translations/Chinese (T).json')).default; break;
            case 'Dutch': loaded = (await import('../Translations/Dutch.json')).default; break;
            case 'Estonian': loaded = (await import('../Translations/Estonian.json')).default; break;
            case 'Farsi': loaded = (await import('../Translations/Farsi.json')).default; break;
            case 'French': loaded = (await import('../Translations/French.json')).default; break;
            case 'German': loaded = (await import('../Translations/German.json')).default; break;
            case 'Greek': loaded = (await import('../Translations/Greek.json')).default; break;
            case 'Italian': loaded = (await import('../Translations/Italian.json')).default; break;
            case 'Polish': loaded = (await import('../Translations/Polish.json')).default; break;
            case 'Portuguese': loaded = (await import('../Translations/Portuguese.json')).default; break;
            case 'Portuguese (Brazil)': loaded = (await import('../Translations/Portuguese (Brazil).json')).default; break;
            case 'Romanian': loaded = (await import('../Translations/Romanian.json')).default; break;
            case 'Russian': loaded = (await import('../Translations/Russian.json')).default; break;
            case 'Spanish': loaded = (await import('../Translations/Spanish.json')).default; break;
            case 'Turkish': loaded = (await import('../Translations/Turkish.json')).default; break;
            default: loaded = defaultTranslations;
        }
        activeTranslations = loaded || defaultTranslations;
        return activeTranslations;
    } catch (error) {
        console.log(`Error loading language file for ${lang}`, error);
        activeTranslations = defaultTranslations;
        return defaultTranslations;
    }
};

export { defaultTranslations };
export default loadLanguage;