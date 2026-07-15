export interface IndividualItem {
  id: string;
  name: string;
  category: 'Pokok' | 'Sekunder';
  subCategory: 'Perlengkapan Dasar' | 'Pakaian' | 'Makan dan minum' | 'Bacaan, dokumen dan alat tulis' | 'Perlengkapan mandi' | 'Sekunder';
  qty?: string;
}

export interface IndividualChecklist {
  memberName: string;
  itemId: string;
  checked: boolean;
}

export interface GroupItem {
  id: string;
  name: string;
  qty?: string;
  status: 'Belum Siap' | 'Sedang Disiapkan' | 'Sudah Siap';
  pic: string; // Member name or empty/all
  notes: string;
}

export type MemberName = 'Rovi' | 'Erwin' | 'Didik' | 'Widy' | 'Sholeh' | 'Kholid';

export const MEMBERS: MemberName[] = ['Rovi', 'Erwin', 'Didik', 'Widy', 'Sholeh', 'Kholid'];

export const INDIVIDUAL_ITEMS: IndividualItem[] = [
  // A. Peralatan Pokok - 1. Perlengkapan Dasar
  { id: 'p_dasar_1', name: 'Carrier / ransel kapasitas 40 atau 60 liter', category: 'Pokok', subCategory: 'Perlengkapan Dasar', qty: '1 buah' },
  { id: 'p_dasar_2', name: 'Matras / alas tidur', category: 'Pokok', subCategory: 'Perlengkapan Dasar', qty: '1 lembar' },
  { id: 'p_dasar_3', name: 'Kantong tidur (sleeping bag)', category: 'Pokok', subCategory: 'Perlengkapan Dasar', qty: '1 buah' },
  { id: 'p_dasar_4', name: 'Kantong plastik besar (trash bag)', category: 'Pokok', subCategory: 'Perlengkapan Dasar', qty: '2 lembar' },
  { id: 'p_dasar_5', name: 'Kantong plastik ukuran ½ atau 1 kg', category: 'Pokok', subCategory: 'Perlengkapan Dasar', qty: '10 lembar' },
  { id: 'p_dasar_6', name: 'Tali Pramuka', category: 'Pokok', subCategory: 'Perlengkapan Dasar', qty: '1 gulung' },
  { id: 'p_dasar_7', name: 'Lampu senter', category: 'Pokok', subCategory: 'Perlengkapan Dasar', qty: '1 buah' },
  { id: 'p_dasar_8', name: 'Pisau', category: 'Pokok', subCategory: 'Perlengkapan Dasar' },

  // A. Peralatan Pokok - 2. Pakaian
  { id: 'p_pakaian_1', name: 'Pakaian dalam', category: 'Pokok', subCategory: 'Pakaian' },
  { id: 'p_pakaian_2', name: 'Kaos olah raga', category: 'Pokok', subCategory: 'Pakaian' },
  { id: 'p_pakaian_3', name: 'Celana olah raga', category: 'Pokok', subCategory: 'Pakaian' },
  { id: 'p_pakaian_4', name: 'Jaket', category: 'Pokok', subCategory: 'Pakaian' },
  { id: 'p_pakaian_5', name: 'Ponco / mantel hujan (bisa dibuka/digelar)', category: 'Pokok', subCategory: 'Pakaian', qty: '1 helai' },
  { id: 'p_pakaian_6', name: 'Sepatu lapangan', category: 'Pokok', subCategory: 'Pakaian', qty: '1 pasang' },
  { id: 'p_pakaian_7', name: 'Kaos kaki', category: 'Pokok', subCategory: 'Pakaian', qty: '2 pasang' },
  { id: 'p_pakaian_8', name: 'Topi rimba', category: 'Pokok', subCategory: 'Pakaian', qty: '1 buah' },

  // A. Peralatan Pokok - 3. Makan dan minum
  { id: 'p_makan_1', name: 'Piring plastik / melamin', category: 'Pokok', subCategory: 'Makan dan minum' },
  { id: 'p_makan_2', name: 'Botol minuman / tumbler', category: 'Pokok', subCategory: 'Makan dan minum' },
  { id: 'p_makan_3', name: 'Makanan untuk 2 hari', category: 'Pokok', subCategory: 'Makan dan minum' },

  // A. Peralatan Pokok - 4. Bacaan, dokumen dan alat tulis
  { id: 'p_bacaan_1', name: 'Mushaf Al Qur’an', category: 'Pokok', subCategory: 'Bacaan, dokumen dan alat tulis', qty: '1' },
  { id: 'p_bacaan_2', name: 'Buku tulis', category: 'Pokok', subCategory: 'Bacaan, dokumen dan alat tulis', qty: '1' },
  { id: 'p_bacaan_3', name: 'Pulpen', category: 'Pokok', subCategory: 'Bacaan, dokumen dan alat tulis', qty: '1' },
  { id: 'p_bacaan_4', name: 'Obat-obatan pribadi (bila diperlukan)', category: 'Pokok', subCategory: 'Bacaan, dokumen dan alat tulis' },
  { id: 'p_bacaan_5', name: 'Kartu identitas', category: 'Pokok', subCategory: 'Bacaan, dokumen dan alat tulis', qty: '1 lembar' },
  { id: 'p_bacaan_6', name: 'Fotokopi kartu identitas', category: 'Pokok', subCategory: 'Bacaan, dokumen dan alat tulis', qty: '2 lembar' },

  // A. Peralatan Pokok - 5. Perlengkapan mandi
  { id: 'p_mandi_1', name: 'Sabun mandi', category: 'Pokok', subCategory: 'Perlengkapan mandi' },
  { id: 'p_mandi_2', name: 'Sikat gigi', category: 'Pokok', subCategory: 'Perlengkapan mandi' },
  { id: 'p_mandi_3', name: 'Pasta gigi', category: 'Pokok', subCategory: 'Perlengkapan mandi' },
  { id: 'p_mandi_4', name: 'Handuk', category: 'Pokok', subCategory: 'Perlengkapan mandi' },

  // B. Peralatan Sekunder
  { id: 's_sekunder_1', name: 'Jam tangan', category: 'Sekunder', subCategory: 'Sekunder' },
  { id: 's_sekunder_2', name: 'Kaos Pandu Keadilan', category: 'Sekunder', subCategory: 'Sekunder' },
  { id: 's_sekunder_3', name: 'Kain sarung', category: 'Sekunder', subCategory: 'Sekunder' },
  { id: 's_sekunder_4', name: 'Sandal jepit', category: 'Sekunder', subCategory: 'Sekunder' },
  { id: 's_sekunder_5', name: 'Skebo / kupluk', category: 'Sekunder', subCategory: 'Sekunder' },
  { id: 's_sekunder_6', name: 'Battere cadangan', category: 'Sekunder', subCategory: 'Sekunder', qty: '4 buah' },
  { id: 's_sekunder_7', name: 'Bola lampu baterei cadangan', category: 'Sekunder', subCategory: 'Sekunder', qty: '1 buah' },
  { id: 's_sekunder_8', name: 'Sarung tangan', category: 'Sekunder', subCategory: 'Sekunder', qty: '1 pasang' },
  { id: 's_sekunder_9', name: 'Kertas tissue', category: 'Sekunder', subCategory: 'Sekunder', qty: '1 bungkus' },
  { id: 's_sekunder_10', name: 'Suplemen dan makanan ringan (vitamin, roti, kue)', category: 'Sekunder', subCategory: 'Sekunder' },
];

export const INITIAL_GROUP_ITEMS: GroupItem[] = [
  {
    id: 'g_item_1',
    name: 'Tenda Regu untuk Kembara',
    qty: 'Sesuai kebutuhan',
    status: 'Belum Siap',
    pic: '',
    notes: 'Bisa sewa, hubungi Kusbiantoro +62 857-7696-0436'
  },
  {
    id: 'g_item_2',
    name: 'Flysheet ukuran 3x4m',
    qty: '2 buah',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  },
  {
    id: 'g_item_3',
    name: 'Peluit',
    qty: 'Secukupnya',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  },
  {
    id: 'g_item_4',
    name: 'Lampu badai',
    qty: '1 buah',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  },
  {
    id: 'g_item_5',
    name: 'Korek api',
    qty: '2 buah',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  },
  {
    id: 'g_item_6',
    name: 'P3K',
    qty: '1 set',
    status: 'Belum Siap',
    pic: '',
    notes: 'Minimal betadine, hansaplast dan counterpain'
  },
  {
    id: 'g_item_7',
    name: 'Kompor parafin / gas portabel',
    qty: '1 buah',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  },
  {
    id: 'g_item_8',
    name: 'Nesting / panci kecil',
    qty: '1 set',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  },
  {
    id: 'g_item_9',
    name: 'Bendera PKS dan Merah putih',
    qty: 'Masing-masing 1',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  },
  {
    id: 'g_item_10',
    name: 'Tali prusik dan webbing',
    qty: 'Secukupnya',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  },
  {
    id: 'g_item_11',
    name: 'Tongkat bambu / rotan / kayu 160 cm',
    qty: '4 batang',
    status: 'Belum Siap',
    pic: '',
    notes: ''
  }
];
