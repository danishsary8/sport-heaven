const metaPixelId = (import.meta.env.VITE_META_PIXEL_ID as string | undefined)?.trim();
import type { ResponseOf } from '../../lib/api';
import { formatUsd, type Lang } from '../../lib/i18n';

export interface HelpBlock {
  heading?: string;
  text?: string[];
  list?: string[];
}
export interface HelpTopic {
  title: string;
  summary: string;
  blocks: HelpBlock[];
  /** Legal text waiting for the owner's review (shown with a banner). */
  draft?: boolean;
}

export const TOPICS = ['delivery', 'returns', 'size-guide', 'contact', 'about', 'terms', 'privacy'] as const;
export type TopicId = (typeof TOPICS)[number];

const en: Record<TopicId, HelpTopic> = {
  delivery: {
    title: 'Delivery and pickup',
    summary: 'Phnom Penh rider, province courier, or free pickup at our stores.',
    blocks: [
      { heading: 'Phnom Penh', text: [] },
      { heading: 'Provinces', text: [] },
      { heading: 'Pick up in store', text: ['Choose a store at checkout and collect your order for free, usually the same day. Bring your order number.'] },
      { heading: 'Good to know', list: ['The exact fee and timing show at checkout before you pay.', 'Your items are held for 30 minutes while you pay. If the time runs out, they go back on sale.', 'You can follow your order on the Track an order page with your order number and phone.'] },
    ],
  },
  returns: {
    title: 'Returns and exchanges',
    summary: 'Exchange a size within {exchange} days, or get a refund within {refund} days.',
    blocks: [
      { heading: 'Exchanges', text: ['You can exchange an item for another size within {exchange} days of receiving it, as long as it is unworn with its tags.'] },
      { heading: 'Refunds', text: ['You can return an item for a refund within {refund} days of receiving it, unworn with its tags. We refund the way you paid.'] },
      { heading: 'What we cannot take back', list: ['Socks and underwear, for hygiene reasons.', 'Items that have been worn, washed or damaged.'] },
      { heading: 'How to start', text: ['Members can start a return from Your account, Orders. Guests can bring the item and the order number to any of our stores, or contact us.'] },
    ],
  },
  'size-guide': {
    title: 'Size guide',
    summary: 'How to find your size for boots, shirts and balls.',
    blocks: [
      { heading: 'Boots', text: ['Measure your foot from heel to longest toe in centimetres, then pick the size with that foot length on the product page’s size guide. Between sizes? Take the larger one.'] },
      { heading: 'Shirts and jackets', text: ['Measure around the fullest part of your chest and compare it with the chart on the product page. Player-version shirts fit closer than fan versions.'] },
      { heading: 'Balls', text: ['Size 5 is for players aged 12 and up, size 4 for ages 8 to 12, size 3 for younger children.'] },
      { text: ['Every product page has its own size guide next to the sizes. You are also welcome to try things on in our stores.'] },
    ],
  },
  contact: {
    title: 'Contact us',
    summary: 'Call, message or visit one of our three stores.',
    blocks: [
      { text: ['The quickest way to reach us is to call or message the store nearest to you. Phone numbers, Telegram and opening hours are on the stores page.'] },
      { heading: 'About an order', text: ['Have your order number ready. We never ask for your ABA password or card PIN.'] },
    ],
  },
  about: {
    title: 'About Sport Heaven',
    summary: 'A football and motorsport shop with three stores in Phnom Penh.',
    blocks: [
      { text: ['Sport Heaven sells football boots, club and national team kits, match balls and F1 teamwear from three stores in Phnom Penh: Sen Sok, Chomkadong and Sonthormuk.', 'Order online and pay with ABA KHQR or a card, or reserve and pick up in store.'] },
      { heading: 'Our products', text: ['Our jerseys, kits, boots, balls and gear are Grade A replicas: high-quality copies, not official products of the clubs or brands shown. Names and logos describe the design.', 'We describe every item honestly. Ask us in store or on Telegram before you buy if you have any question.'] },
    ],
  },
  terms: {
    title: 'Terms of sale',
    summary: 'The rules for buying from Sport Heaven.',
    draft: true,
    blocks: [
      { heading: 'What we sell', text: ['Our products are Grade A replicas, not official products of the clubs or brands shown. Each product page says so.'] },
      { heading: 'Prices', text: ['Prices are in US dollars. The price you pay is the one shown at checkout.'] },
      { heading: 'Orders and payment', text: ['Your order is confirmed once payment is received, or, for pickup orders paid in store, once you collect and pay. Unpaid items are held for 30 minutes.'] },
      { heading: 'Delivery', text: ['Delivery times are estimates. See Delivery and pickup.'] },
      { heading: 'Returns', text: ['See Returns and exchanges.'] },
      { heading: 'Personalised items', text: ['Shirts printed with a name and number are made for you.'] },
    ],
  },
  privacy: {
    title: 'Privacy',
    summary: 'What we keep about you and why.',
    draft: true,
    blocks: [
      { heading: 'What we keep', list: ['Your name, phone number and, if you give it, your email.', 'Your delivery addresses and your orders.', 'Your points and member tier.'] },
      { heading: 'Why', text: ['To deliver your orders, contact you about them, and give you member prices and points.'] },
      {
        heading: 'What we do not do',
        list: [
          'We do not sell your details.',
          metaPixelId
            ? 'We use the Meta Pixel to measure our Facebook and Instagram ads. It tells Meta which pages were visited; it never sends your name, phone number or orders.'
            : 'We do not use advertising trackers on this site.',
        ],
      },
      { heading: 'Your choices', text: ['You can change your details or delete your account from Your account, Profile. Orders still being delivered are kept until they are finished.'] },
    ],
  },
};

const km: Record<TopicId, HelpTopic> = {
  'size-guide': {
    title: 'របៀបជ្រើសរើសទំហំ',
    summary: 'របៀបវាស់ និងជ្រើសរើសទំហំស្បែកជើង អាវ និងបាល់ឱ្យបានត្រឹមត្រូវ។',
    blocks: [
      { heading: 'ស្បែកជើងបាល់ទាត់', text: ['វាស់ប្រវែងបាតជើងពីកែងជើងដល់ចុងម្រាមជើងដែលវែងជាងគេ គិតជាសង់ទីម៉ែត្រ។ ផ្ទៀងប្រវែងនេះនឹងតារាងទំហំនៅលើទំព័រទំនិញ។ បើនៅចន្លោះទំហំពីរ សូមយកទំហំធំជាង។'] },
      { heading: 'អាវ និងអាវក្រៅ', text: ['វាស់ជុំវិញទ្រូងត្រង់កន្លែងដែលធំជាងគេ រួចផ្ទៀងនឹងតារាងទំហំនៅលើទំព័រទំនិញ។ អាវសម្រាប់កីឡាករ (Player) រាងរឹបជាងអាវសម្រាប់អ្នកគាំទ្រ (Fan)។'] },
      { heading: 'បាល់ទាត់', text: ['បាល់លេខ ៥ សម្រាប់អ្នកមានអាយុចាប់ពី ១២ ឆ្នាំឡើងទៅ លេខ ៤ សម្រាប់កុមារអាយុពី ៨ ដល់ ១២ ឆ្នាំ និងលេខ ៣ សម្រាប់កុមារអាយុក្រោម ៨ ឆ្នាំ។'] },
      { text: ['នៅលើទំព័រទំនិញនីមួយៗ មានតារាងទំហំនៅជាប់កន្លែងជ្រើសរើសទំហំ។ អ្នកក៏អាចមកសាកផ្ទាល់នៅហាងបានដែរ។'] },
    ],
  },
  terms: {
    title: 'លក្ខខណ្ឌនៃការលក់',
    summary: 'លក្ខខណ្ឌសម្រាប់ការទិញទំនិញពី Sport Heaven។',
    draft: true,
    blocks: [
      { heading: 'ទំនិញរបស់យើង', text: ['ទំនិញរបស់យើងជាផលិតផលចម្លងកម្រិត A (Grade A) មិនមែនជាផលិតផលផ្លូវការរបស់ក្លឹប ឬម៉ាកដែលបានបង្ហាញនោះទេ។ យើងបានបញ្ជាក់រឿងនេះនៅលើទំព័រទំនិញនីមួយៗ។'] },
      { heading: 'តម្លៃ', text: ['តម្លៃទំនិញគិតជាដុល្លារអាមេរិក។ អ្នកបង់តាមតម្លៃដែលបង្ហាញនៅពេលបញ្ជាទិញ។'] },
      { heading: 'ការបញ្ជាទិញ និងការបង់ប្រាក់', text: ['យើងបញ្ជាក់ការបញ្ជាទិញនៅពេលទទួលបានប្រាក់។ បើអ្នកជ្រើសរើសបង់ប្រាក់នៅហាង យើងនឹងបញ្ជាក់នៅពេលអ្នកមកយកទំនិញ និងបង់ប្រាក់រួច។ យើងទុកទំនិញដែលមិនទាន់បង់ប្រាក់ជូនអ្នករយៈពេល ៣០ នាទី។'] },
      { heading: 'ការដឹកជញ្ជូន', text: ['ពេលវេលាដឹកជញ្ជូនគ្រាន់តែជាការប៉ាន់ស្មានប៉ុណ្ណោះ។ សូមមើល «ការដឹកជញ្ជូន និងការមកយកនៅហាង»។'] },
      { heading: 'ការប្រគល់ទំនិញវិញ', text: ['សូមមើល «ការប្តូរ និងការប្រគល់ទំនិញវិញ»។'] },
      { heading: 'ទំនិញធ្វើតាមការកុម្ម៉ង់', text: ['អាវដែលបោះពុម្ពឈ្មោះ និងលេខតាមការកុម្ម៉ង់ គឺធ្វើជាពិសេសសម្រាប់អ្នក។'] },
    ],
  },
  privacy: {
    title: 'ឯកជនភាព',
    summary: 'ព័ត៌មានដែលយើងរក្សាទុក និងគោលបំណងនៃការប្រើប្រាស់។',
    draft: true,
    blocks: [
      { heading: 'ព័ត៌មានដែលយើងរក្សាទុក', list: ['ឈ្មោះ លេខទូរស័ព្ទ និងអ៊ីមែល បើអ្នកបានផ្តល់អ៊ីមែល។', 'អាសយដ្ឋានដឹកជញ្ជូន និងការបញ្ជាទិញរបស់អ្នក។', 'ពិន្ទុ និងកម្រិតសមាជិករបស់អ្នក។'] },
      { heading: 'គោលបំណងនៃការប្រើប្រាស់', text: ['យើងប្រើព័ត៌មាននេះដើម្បីដឹកទំនិញជូនអ្នក ទាក់ទងអ្នកអំពីការបញ្ជាទិញ និងផ្តល់តម្លៃពិសេសសម្រាប់សមាជិក ព្រមទាំងពិន្ទុ។'] },
      { heading: 'ការចែករំលែកព័ត៌មាន និងការផ្សាយពាណិជ្ជកម្ម', list: [
        'យើងមិនលក់ព័ត៌មានរបស់អ្នកទេ។',
        metaPixelId
          ? 'យើងប្រើ Meta Pixel ដើម្បីវាស់ប្រសិទ្ធភាពនៃការផ្សាយពាណិជ្ជកម្មលើ Facebook និង Instagram។ ឧបករណ៍នេះប្រាប់ Meta ថាអ្នកបានចូលមើលទំព័រណាខ្លះ ប៉ុន្តែមិនផ្ញើឈ្មោះ លេខទូរស័ព្ទ ឬការបញ្ជាទិញរបស់អ្នកទៅ Meta ទេ។'
          : 'យើងមិនប្រើឧបករណ៍តាមដានសម្រាប់ការផ្សាយពាណិជ្ជកម្មលើគេហទំព័រនេះទេ។',
      ] },
      { heading: 'ជម្រើសរបស់អ្នក', text: ['អ្នកអាចកែព័ត៌មាន ឬលុបគណនីបាន ដោយចូលទៅកាន់គណនីរបស់អ្នក រួចជ្រើសរើស «ប្រវត្តិរូប»។ ចំពោះទំនិញដែលកំពុងដឹក យើងនឹងរក្សាព័ត៌មានបញ្ជាទិញរហូតដល់ដឹករួច។'] },
    ],
  },
  about: {
    title: 'អំពី Sport Heaven',
    summary: 'ហាងបាល់ទាត់ និងកីឡាម៉ូតូ ដែលមានហាងបីនៅភ្នំពេញ។',
    blocks: [
      { text: ['Sport Heaven លក់ស្បែកជើងបាល់ទាត់ អាវក្លឹប និងអាវក្រុមជម្រើសជាតិ បាល់ និងសម្លៀកបំពាក់ F1 ពីហាងបីនៅភ្នំពេញ៖ សែនសុខ ចម្ការដូង និងសន្ធរម៉ុក។', 'បញ្ជាទិញតាមអនឡាញ ហើយបង់ប្រាក់តាម ABA KHQR ឬកាត ឬកក់ទុក ហើយមកយកនៅហាង។'] },
      { heading: 'ផលិតផលរបស់យើង', text: ['អាវ ស្បែកជើង បាល់ និងសម្ភារៈរបស់យើង គឺជាផលិតផលចម្លងកម្រិត A (Grade A replica)៖ ជាផលិតផលចម្លងគុណភាពខ្ពស់ មិនមែនជាផលិតផលផ្លូវការរបស់ក្លឹប ឬម៉ាកដែលបង្ហាញនោះទេ។ ឈ្មោះ និងស្លាកសញ្ញា បង្ហាញពីម៉ូដ។', 'យើងពិពណ៌នាទំនិញនីមួយៗដោយស្មោះត្រង់។ សូមសួរយើងនៅហាង ឬតាម Telegram មុនពេលទិញ ប្រសិនបើមានសំណួរ។'] },
    ],
  },
  delivery: {
    title: 'ការដឹកជញ្ជូន និងការមកយកនៅហាង',
    summary: 'យើងដឹកជូនក្នុងភ្នំពេញ ឬផ្ញើតាមក្រុមហ៊ុនដឹកជញ្ជូនទៅខេត្ត។ អ្នកក៏អាចមកយកនៅហាងដោយឥតគិតថ្លៃបានដែរ។',
    blocks: [
      { heading: 'ភ្នំពេញ', text: [] },
      { heading: 'ខេត្ត', text: [] },
      { heading: 'មកយកនៅហាង', text: ['ជ្រើសរើសហាងនៅពេលបញ្ជាទិញ ហើយមកយកដោយឥតគិតថ្លៃ ជាធម្មតាក្នុងថ្ងៃដដែល។ សូមយកលេខបញ្ជាទិញមកជាមួយ។'] },
      { heading: 'គួរដឹង', list: ['ថ្លៃ និងពេលវេលាពិតប្រាកដ បង្ហាញនៅពេលបញ្ជាទិញ មុនពេលអ្នកបង់ប្រាក់។', 'ទំនិញរបស់អ្នកត្រូវបានរក្សាទុក 30 នាទី ខណៈពេលអ្នកបង់ប្រាក់។', 'អ្នកអាចតាមដានការបញ្ជាទិញនៅទំព័រតាមដាន ដោយប្រើលេខបញ្ជាទិញ និងលេខទូរស័ព្ទ។'] },
    ],
  },
  returns: {
    title: 'ការប្តូរ និងការប្រគល់ទំនិញវិញ',
    summary: 'ប្តូរទំហំក្នុងរយៈពេល {exchange} ថ្ងៃ ឬទទួលប្រាក់វិញក្នុងរយៈពេល {refund} ថ្ងៃ។',
    blocks: [
      { heading: 'ការប្តូរ', text: ['អ្នកអាចប្តូរទំនិញជាទំហំផ្សេងក្នុងរយៈពេល {exchange} ថ្ងៃ បន្ទាប់ពីទទួលបាន ប្រសិនបើមិនទាន់ពាក់ និងនៅមានស្លាក។'] },
      { heading: 'ការសងប្រាក់វិញ', text: ['អ្នកអាចប្រគល់ទំនិញវិញដើម្បីទទួលប្រាក់វិញក្នុងរយៈពេល {refund} ថ្ងៃ ប្រសិនបើមិនទាន់ពាក់ និងនៅមានស្លាក។ យើងសងតាមវិធីដែលអ្នកបានបង់។'] },
      { heading: 'អ្វីដែលយើងមិនអាចទទួលវិញ', list: ['ស្រោមជើង និងខោអាវក្នុង ដោយសារអនាម័យ។', 'ទំនិញដែលបានពាក់ បោកគក់ ឬខូច។'] },
      { heading: 'របៀបចាប់ផ្តើម', text: ['បើអ្នកជាសមាជិក សូមចូលគណនី រួចជ្រើសរើស «ការបញ្ជាទិញ» ដើម្បីដាក់សំណើ។ បើអ្នកទិញដោយមិនបានចូលគណនី សូមយកទំនិញ និងលេខបញ្ជាទិញមកសាខាណាមួយ ឬទាក់ទងមកយើង។'] },
    ],
  },
  contact: {
    title: 'ទាក់ទងមកយើង',
    summary: 'ទូរស័ព្ទ ផ្ញើសារ ឬអញ្ជើញមកសាខាណាមួយក្នុងចំណោមសាខាទាំងបី។',
    blocks: [
      { text: ['វិធីលឿនបំផុតគឺហៅ ឬផ្ញើសារទៅសាខាដែលនៅជិតអ្នក។ លេខទូរស័ព្ទ Telegram និងម៉ោងបើក មាននៅទំព័រហាង។'] },
      { heading: 'អំពីការបញ្ជាទិញ', text: ['សូមត្រៀមលេខបញ្ជាទិញរបស់អ្នក។ យើងមិនដែលសុំពាក្យសម្ងាត់ ABA ឬលេខ PIN កាតរបស់អ្នកទេ។'] },
    ],
  },
};

type Policy = ResponseOf<'/v1/checkout/policy', 'get'>;

function feeText(rate: Policy['rider'] | undefined, lang: Lang): string {
  if (!rate) return lang === 'km' ? 'សូមពិនិត្យជម្រើសដឹកជញ្ជូននៅពេលបញ្ជាទិញ។' : 'Check availability and fees at checkout.';
  const fee = formatUsd(rate.feeCents);
  const threshold = rate.freeOverCents === null ? null : formatUsd(rate.freeOverCents);
  if (lang === 'km') return threshold ? `ថ្លៃដឹក ${fee}។ ដឹកឥតគិតថ្លៃចាប់ពី ${threshold}។` : `ថ្លៃដឹក ${fee}។`;
  return threshold ? `Delivery is ${fee}, free on orders of ${threshold} or more after discounts.` : `Delivery costs ${fee}.`;
}

export function helpTopic(id: TopicId, lang: Lang, policy?: Policy): { topic: HelpTopic; englishOnly: boolean } {
  const translated = lang === 'km' ? km[id] : undefined;
  const topic = translated ?? en[id];
  if (id === 'delivery') {
    if (policy?.pickupOnly) {
      const summary = lang === 'km' ? 'អាចមកយកនៅហាងតែប៉ុណ្ណោះ។' : 'Only in-store pickup is available.';
      return { topic: { ...topic, summary, blocks: [{ text: [summary] }, topic.blocks[2]!] }, englishOnly: false };
    }
    const blocks = topic.blocks.map((block, i) => i < 2
      ? { ...block, text: [feeText(i === 0 ? policy?.rider : policy?.courier, lang)] }
      : block);
    return { topic: { ...topic, blocks }, englishOnly: false };
  }
  if (id === 'returns') {
    if (!policy) {
      const summary = lang === 'km' ? 'សូមពិនិត្យកាលបរិច្ឆេទក្នុងការបញ្ជាទិញរបស់អ្នក។' : 'Check your order for return deadlines.';
      return { topic: { ...topic, summary, blocks: [{ text: [summary] }, ...topic.blocks.slice(2)] }, englishOnly: false };
    }
    const fill = (s: string) => s.replace('{exchange}', String(policy.exchangeDays)).replace('{refund}', String(policy.refundDays));
    const blocks = topic.blocks.map((b) => ({ ...b, text: b.text?.map(fill) }));
    return { topic: { ...topic, summary: fill(topic.summary), blocks }, englishOnly: false };
  }
  return { topic, englishOnly: lang === 'km' && !translated };
}
