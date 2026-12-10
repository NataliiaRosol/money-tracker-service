import { CategoryType } from '../../generated/prisma/enums.js';
import type { Language } from '../../lib/i18n.js';
import type { CategoryIcon } from './category.icons.js';

const { EXPENSE, INCOME } = CategoryType;

// names are stored in the user's language once, at sign-up (see resolveLanguage: uk/ru → uk, else en).
// After that they are the user's own categories: switching the UI language doesn't rename them
const DEFAULTS = [
    // Витрати / Expenses
    { name: { uk: 'Продукти', en: 'Groceries' }, type: EXPENSE, icon: 'shopping-cart' },
    { name: { uk: 'Кафе та ресторани', en: 'Cafes & restaurants' }, type: EXPENSE, icon: 'utensils' },
    { name: { uk: 'Транспорт', en: 'Transport' }, type: EXPENSE, icon: 'bus' },
    { name: { uk: 'Авто', en: 'Car' }, type: EXPENSE, icon: 'car' },
    { name: { uk: 'Житло', en: 'Housing' }, type: EXPENSE, icon: 'house' },
    { name: { uk: 'Комунальні послуги', en: 'Utilities' }, type: EXPENSE, icon: 'zap' },
    { name: { uk: 'Зв\'язок та інтернет', en: 'Phone & internet' }, type: EXPENSE, icon: 'wifi' },
    { name: { uk: 'Здоров\'я', en: 'Health' }, type: EXPENSE, icon: 'heart-pulse' },
    { name: { uk: 'Краса та догляд', en: 'Beauty & care' }, type: EXPENSE, icon: 'sparkles' },
    { name: { uk: 'Одяг та взуття', en: 'Clothes & shoes' }, type: EXPENSE, icon: 'shirt' },
    { name: { uk: 'Розваги', en: 'Entertainment' }, type: EXPENSE, icon: 'gamepad-2' },
    { name: { uk: 'Освіта', en: 'Education' }, type: EXPENSE, icon: 'graduation-cap' },
    { name: { uk: 'Подарунки', en: 'Gifts' }, type: EXPENSE, icon: 'gift' },
    { name: { uk: 'Подорожі', en: 'Travel' }, type: EXPENSE, icon: 'plane' },
    { name: { uk: 'Підписки', en: 'Subscriptions' }, type: EXPENSE, icon: 'repeat' },
    { name: { uk: 'Дім', en: 'Home' }, type: EXPENSE, icon: 'sofa' },
    { name: { uk: 'Діти', en: 'Kids' }, type: EXPENSE, icon: 'baby' },
    { name: { uk: 'Тварини', en: 'Pets' }, type: EXPENSE, icon: 'paw-print' },
    { name: { uk: 'Інше', en: 'Other' }, type: EXPENSE, icon: 'circle-ellipsis' },

    // { name: { uk: 'Театр', en: 'Theatre' }, type: EXPENSE, icon: 'drama' },
    // { name: { uk: 'Фільми', en: 'Movies' }, type: EXPENSE, icon: 'film' },
    // { name: { uk: 'Спортивні події', en: 'Sports events' }, type: EXPENSE, icon: 'trophy' },
    // { name: { uk: 'Робочі внески', en: 'Work expenses' }, type: EXPENSE, icon: 'briefcase' },
    // { name: { uk: 'Благодійність', en: 'Charity' }, type: EXPENSE, icon: 'hand-heart' },
    // { name: { uk: 'Техніка', en: 'Electronics' }, type: EXPENSE, icon: 'smartphone' },
    // { name: { uk: 'Оренда', en: 'Rent' }, type: EXPENSE, icon: 'key-round' },

    // Доходи / Income
    { name: { uk: 'Зарплата', en: 'Salary' }, type: INCOME, icon: 'wallet' },
    { name: { uk: 'Фриланс', en: 'Freelance' }, type: INCOME, icon: 'laptop' },
    { name: { uk: 'Подарунки', en: 'Gifts' }, type: INCOME, icon: 'gift' },
    { name: { uk: 'Відсотки та кешбек', en: 'Interest & cashback' }, type: INCOME, icon: 'percent' },
    { name: { uk: 'Продаж речей', en: 'Selling items' }, type: INCOME, icon: 'tag' },
    { name: { uk: 'Інше', en: 'Other' }, type: INCOME, icon: 'circle-ellipsis' },
] satisfies { name: Record<Language, string>; type: CategoryType; icon: CategoryIcon }[];

export function getDefaultCategories(lang: Language) {
    return DEFAULTS.map((c) => ({ ...c, name: c.name[lang], isDefault: true }));
}
