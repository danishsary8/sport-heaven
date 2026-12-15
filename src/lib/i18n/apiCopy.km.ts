/** Only translate known customer-facing cases. Preserve unknown server instructions. */
const messages = new Map([
  ['offline', 'មិនអាចភ្ជាប់ទៅហាងបានទេ។ សូមពិនិត្យអ៊ីនធឺណិត រួចសាកម្តងទៀត។'],
  ['network', 'មិនអាចទាក់ទងប្រព័ន្ធហាងបានទេ។ សូមសាកម្តងទៀត។'],
  ['timeout', 'ប្រព័ន្ធឆ្លើយតបយឺត។ សូមសាកម្តងទៀត។'],
  ['cart_empty', 'កន្ត្រកនៅទទេ។ សូមដាក់ទំនិញក្នុងកន្ត្រកសិន។'],
  ['checkout_not_ready', 'សូមពិនិត្យទំនិញក្នុងកន្ត្រក មុនបន្តបញ្ជាទិញ។'],
  ['stock_changed', 'ចំនួនទំនិញក្នុងស្តុកបានប្រែប្រួល។ សូមពិនិត្យកន្ត្រកម្តងទៀត។'],
  ['order_not_cancellable', 'អ្នកមិនអាចលុបចោលការបញ្ជាទិញនេះនៅទីនេះបានទៀតទេ។ សូមទាក់ទងហាង។'],
  ['order_not_payable', 'ការបញ្ជាទិញនេះលែងអាចបង់ប្រាក់បានហើយ។'],
  ['order_not_found', 'រកមិនឃើញការបញ្ជាទិញនេះទេ។'],
  ['payment_method_unavailable', 'មិនអាចប្រើវិធីបង់ប្រាក់នេះសម្រាប់ការបញ្ជាទិញនេះបានទេ។'],
  ['request_in_progress', 'យើងកំពុងដំណើរការសំណើរបស់អ្នក។ សូមរង់ចាំបន្តិច។'],
  ['busy', 'មានអ្នកបញ្ជាទិញច្រើននៅពេលនេះ។ សូមរង់ចាំបន្តិច រួចសាកម្តងទៀត។'],
]);

export function khmerApiMessage(code: string, original: string): string {
  if (code === 'insufficient_stock') {
    if (original === 'This size is sold out') return 'អស់ទំហំនេះពីស្តុកហើយ។';
    if (original === 'Not enough in stock for that quantity') return 'ទំនិញក្នុងស្តុកមិនគ្រប់តាមចំនួនដែលអ្នកចង់បានទេ។';
    const left = /^Only (\d+) available$/.exec(original);
    if (left) return `នៅសល់តែ ${left[1]} ប៉ុណ្ណោះ។`;
  }
  if (code === 'cart_limit') {
    const limit = original.match(/\d+/)?.[0];
    if (limit && original === `You can add up to ${limit} of one item`) return `ទំនិញមួយមុខអាចដាក់ក្នុងកន្ត្រកបានច្រើនបំផុត ${limit}។`;
    if (limit && original === `Your bag can hold up to ${limit} different items`) return `អ្នកអាចដាក់ទំនិញក្នុងកន្ត្រកបានច្រើនបំផុត ${limit} មុខ។`;
    if (limit && original === `Your bag can hold up to ${limit} items in total`) return `ចំនួនទំនិញសរុបក្នុងកន្ត្រកមិនអាចលើសពី ${limit} ទេ។`;
  }
  return messages.get(code) ?? original;
}
