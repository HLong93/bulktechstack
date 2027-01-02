import type { Locale } from './languages';

interface LandingCopy {
  title: string;
  description: string;
  theme: string;
  headline: string | string[];
  intro: string;
  start: string;
  free: string;
  english: string;
  example: string;
  caption: string;
  workflow: string;
  steps: [string, string, string];
  caveat: string;
  pack: string;
  price: string;
  terms: string;
  debit: string;
  pricing: string;
  privacy: string;
  legal: string;
}

// BulkTechStack copy: HLO-138 (ja), HLO-146 (fr/pt), MX and CRM intent from HLO-366.
export const copy: Record<Locale, LandingCopy> = {
  fr: {
    title: 'Vérifier les MX en lot et enrichir un CSV de domaines | BulkTechStack',
    description: 'Vérifiez les enregistrements MX de plusieurs domaines, puis exportez les données DNS sans perdre vos identifiants CRM. Jusqu’à 10 domaines gratuits par lot.',
    theme: 'Changer de thème',
    headline: 'Qui héberge la messagerie de vos comptes clients ?',
    intro: 'Partez de votre export CRM. Vérifiez les enregistrements MX de plusieurs domaines en une seule fois, puis récupérez un CSV enrichi sans perdre vos identifiants clients.',
    start: 'Importer un CSV',
    free: 'Jusqu’à 10 domaines gratuits par lot',
    english: 'Outil et tarifs en anglais',
    example: 'Exemple fictif · 3 comptes, 2 domaines',
    caption: 'Une seule recherche pour atlas.example. Les deux comptes gardent chacun leur ligne et leur identifiant.',
    workflow: 'Du fichier CRM au CSV enrichi',
    steps: [
      'Importez le CSV et choisissez la colonne des domaines de vos clients.',
      'Vérifiez les doublons, puis lancez le lot. Comparez les MX publiés avec les serveurs attendus après une migration.',
      'Relisez les cas incertains et les règles SPF et DMARC, puis exportez le CSV avec les colonnes d’origine.',
    ],
    caveat: 'Un relais de messagerie peut masquer le fournisseur final. Les MX indiquent où arrivent les messages, pas nécessairement où sont hébergées les boîtes mail.',
    pack: 'Plus de 10 domaines à vérifier ?',
    price: '29 USD',
    terms: 'Le CSV Pack comprend 5 crédits sans date d’expiration, pour 250 domaines distincts maximum par lot. Paiement unique de 29 USD, sans abonnement ni reconduction et sans compte requis avant le paiement (lien ou code de récupération par e-mail en option).',
    debit: 'Un crédit est décompté si le lot payant confirmé se termine avec plus de 10 résultats exploitables. Aucun débit si le traitement est arrêté ou échoue.',
    pricing: 'Voir le CSV Pack',
    privacy: 'Confidentialité',
    legal: 'Conditions d’utilisation',
  },
  ja: {
    title: '複数ドメインのMXレコードをCSVで一括確認｜BulkTechStack',
    description: 'メール移行後の配送先を公開DNSで照合。顧客IDや元の列を残して、SPF・DMARCの確認結果をCSVで出力できます。1回10ドメインまで無料です。',
    theme: '表示テーマを切り替える',
    headline: ['メールの配送先は', '新しいサーバーに', '切り替わっていますか？'],
    intro: 'ドメインを1件ずつ調べる代わりに、CSVからMXレコードを一括確認。移行前の宛先が残っていないかを照合し、顧客IDを残したまま結果をCSVで出力できます。',
    start: 'CSVでまとめて照合する',
    free: '1回10ドメインまで無料',
    english: 'ツールと料金ページは英語で開きます',
    example: '架空の例：顧客3件、ドメイン2件',
    caption: 'atlas.example の照会は1回だけ。出力するCSVには、顧客IDが異なる2行がそのまま残ります。',
    workflow: '顧客台帳と公開DNSを照合する手順',
    steps: [
      '自社または確認の許可を得たドメインのCSVを読み込み、ドメインが入った列を選びます。',
      '重複を除いた件数を確認して照会します。MXの宛先と優先度を移行先の指定値と照合します。',
      'SPFとDMARCも確認し、元の列を残してCSVに出力します。差異がある行を担当者に共有しましょう。',
    ],
    caveat: 'MXに表示されるのは、迷惑メール対策の中継先かもしれません。サービス名だけで契約先を判断せず、元のレコードを確認してください。',
    pack: '11ドメイン以上をまとめて確認する方へ',
    price: '29米ドル',
    terms: 'CSV Packは29米ドル・5回分の買い切りです。1回につき重複を除いて最大250ドメイン。月額料金も自動更新もなく、利用期限はありません。お支払い前のGoogleログインは不要で、任意のバックアップ用メールまたは復元コードで残数を復元できます。',
    debit: '有料での実行を承認し、有効な結果が11件以上得られた場合に1回分を消費します。中断や失敗の場合は消費しません。',
    pricing: 'CSV Packの料金を見る',
    privacy: 'プライバシーポリシー',
    legal: '利用規約',
  },
  pt: {
    title: 'Consultar MX em lote e enriquecer um CSV por domínio | BulkTechStack',
    description: 'Identifique possíveis provedores de e-mail pelo DNS público de vários domínios. Exporte um CSV com as colunas do CRM. Até 10 domínios grátis por lote.',
    theme: 'Alternar tema',
    headline: 'Que serviço de e‑mail cada empresa da lista usa?',
    intro: 'Consulte os registros MX de vários domínios sem abrir cada site. Exporte um CSV com os sinais do DNS ao lado dos dados do CRM, sem perder o ID de cada cliente.',
    start: 'Importar CSV',
    free: 'Até 10 domínios grátis por lote',
    english: 'Ferramenta e preços em inglês',
    example: 'Exemplo fictício · 3 contas, 2 domínios',
    caption: 'Uma única consulta para atlas.example. Na planilha, cada conta mantém sua linha e seu ID.',
    workflow: 'Da planilha do CRM ao CSV enriquecido',
    steps: [
      'Importe o CSV e escolha a coluna que contém os domínios das empresas.',
      'Confira o número de domínios distintos e inicie a consulta. Após uma migração, compare os registros MX com os valores indicados pelo novo provedor.',
      'Revise os casos inconclusivos, confira SPF e DMARC e exporte o CSV com as colunas originais.',
    ],
    caveat: 'Um filtro de spam pode aparecer no lugar do provedor final. Os registros MX indicam quem recebe as mensagens, mas nem sempre revelam onde ficam as caixas de e-mail.',
    pack: 'Mais de 10 domínios na lista?',
    price: 'US$ 29',
    terms: 'O CSV Pack inclui 5 créditos sem prazo de validade para lotes de até 250 domínios distintos. Pagamento único de US$ 29, sem assinatura nem renovação automática e sem login obrigatório antes do pagamento (link ou código de recuperação por e-mail opcional).',
    debit: 'Só descontamos um crédito quando um lote pago e confirmado termina com mais de 10 resultados utilizáveis. Se o processamento falhar ou for interrompido, você não gasta o crédito.',
    pricing: 'Ver preço do CSV Pack',
    privacy: 'Privacidade',
    legal: 'Termos de uso',
  },
};
