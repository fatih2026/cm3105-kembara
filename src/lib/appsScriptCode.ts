export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * ====================================================================
 * KEMBARA MONITORING REAL-TIME AUTOMATION & FORMATTING SCRIPT
 * ====================================================================
 * Script ini dirancang khusus untuk Google Spreadsheet "Monitoring Persiapan KEMBARA CM3105".
 * 
 * FITUR UTAMA:
 * 1. Format Otomatis Real-time (onEdit): Memberikan warna menarik (Hijau, Kuning, Merah)
 *    secara otomatis saat status checklist individu atau regu diubah langsung di Spreadsheet.
 * 2. Menu Kustom Kembara: Menambahkan menu "KEMBARA Menu" di atas Spreadsheet Anda
 *    untuk memicu formatting manual dan audit kesiapan PIC secara instan.
 * 3. Notifikasi Status Kesiapan: Memeriksa dan melaporkan statistik kesiapan regu.
 * 
 * CARA INSTALASI:
 * 1. Di Google Spreadsheet Anda, buka menu "Extensions" -> "Apps Script".
 * 2. Hapus semua kode default di dalam editor (jika ada).
 * 3. Copy-paste seluruh kode di bawah ini ke editor Apps Script.
 * 4. Klik tombol simpan (ikon disket) atau tekan Ctrl+S / Cmd+S.
 * 5. Refresh halaman Google Spreadsheet Anda. Menu kustom "KEMBARA Menu" akan muncul di sebelah "Help".
 */

function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('KEMBARA Menu 🧭')
    .addItem('🎨 Format & Percantik Tabel', 'formatSheetBeautifully')
    .addSeparator()
    .addItem('📊 Cek Kelengkapan & PIC Regu', 'checkGroupReadiness')
    .addItem('💡 Petunjuk Sinkronisasi', 'showHelpDialog')
    .addToUi();
}

/**
 * Trigger otomatis setiap kali ada sel yang diedit di Spreadsheet.
 * Melakukan auto-formatting instan untuk status.
 */
function onEdit(e) {
  if (!e) return;
  const range = e.range;
  const sheet = range.getSheet();
  const sheetName = sheet.getName();
  const row = range.getRow();
  const col = range.getColumn();
  
  // Lewati baris header pertama
  if (row === 1) return;

  if (sheetName === 'Status_Individu' && col === 7) {
    // Kolom G (Status_Siap) diedit
    const value = range.getValue().toString().toUpperCase();
    if (value === 'TRUE') {
      range.setBackground('#d1fae5').setFontColor('#065f46').setFontWeight('bold'); // Hijau muda emerald
    } else {
      range.setBackground('#fee2e2').setFontColor('#991b1b').setFontWeight('bold'); // Merah muda rose
    }
  } else if (sheetName === 'Status_Regu' && col === 4) {
    // Kolom D (Status) di sheet Regu diedit
    const value = range.getValue().toString();
    applyReguFormatting(range, value);
  }
}

/**
 * Menerapkan formatting warna untuk status regu bersama
 */
function applyReguFormatting(range, value) {
  if (value === 'Sudah Siap') {
    range.setBackground('#d1fae5').setFontColor('#065f46').setFontWeight('bold');
  } else if (value === 'Sedang Disiapkan') {
    range.setBackground('#fef3c7').setFontColor('#92400e').setFontWeight('bold');
  } else {
    range.setBackground('#fee2e2').setFontColor('#991b1b').setFontWeight('bold');
  }
}

/**
 * Memformat seluruh tabel secara otomatis dengan border, warna, dan jenis huruf profesional.
 */
function formatSheetBeautifully() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();
  
  // 1. Format Status_Individu
  const individuSheet = ss.getSheetByName('Status_Individu');
  if (individuSheet) {
    const lastRow = individuSheet.getLastRow();
    if (lastRow > 1) {
      // Format Header
      individuSheet.getRange('A1:G1')
        .setBackground('#0f172a') // Slate 900
        .setFontColor('#ffffff')
        .setFontWeight('bold')
        .setHorizontalAlignment('center');
      
      // Atur font seluruh sheet
      individuSheet.getRange(1, 1, lastRow, 7).setFontFamily('Arial');
      
      // Auto-formatting untuk kolom G
      const statusRange = individuSheet.getRange(2, 7, lastRow - 1, 1);
      const values = statusRange.getValues();
      for (let i = 0; i < values.length; i++) {
        const cell = statusRange.getCell(i + 1, 1);
        const val = values[i][0].toString().toUpperCase();
        if (val === 'TRUE') {
          cell.setBackground('#d1fae5').setFontColor('#065f46').setFontWeight('bold');
        } else {
          cell.setBackground('#fee2e2').setFontColor('#991b1b').setFontWeight('bold');
        }
      }
      
      // Tambahkan gridline tipis
      individuSheet.getRange(1, 1, lastRow, 7)
        .setBorder(true, true, true, true, true, true, '#e2e8f0', SpreadsheetApp.BorderStyle.SOLID);
    }
  }
  
  // 2. Format Status_Regu
  const reguSheet = ss.getSheetByName('Status_Regu');
  if (reguSheet) {
    const lastRow = reguSheet.getLastRow();
    if (lastRow > 1) {
      // Format Header
      reguSheet.getRange('A1:F1')
        .setBackground('#1e1b4b') // Indigo 950
        .setFontColor('#ffffff')
        .setFontWeight('bold')
        .setHorizontalAlignment('center');
      
      // Atur font seluruh sheet
      reguSheet.getRange(1, 1, lastRow, 6).setFontFamily('Arial');
      
      // Auto-formatting untuk kolom D
      const statusRange = reguSheet.getRange(2, 4, lastRow - 1, 1);
      const values = statusRange.getValues();
      for (let i = 0; i < values.length; i++) {
        const cell = statusRange.getCell(i + 1, 1);
        applyReguFormatting(cell, values[i][0].toString());
      }
      
      // Tambahkan gridline tipis
      reguSheet.getRange(1, 1, lastRow, 6)
        .setBorder(true, true, true, true, true, true, '#e2e8f0', SpreadsheetApp.BorderStyle.SOLID);
    }
  }
  
  ui.alert('Sukses 🎉', 'Tabel Status_Individu & Status_Regu berhasil diformat secara profesional dengan tema KEMBARA!', ui.ButtonSet.OK);
}

/**
 * Melakukan audit kesiapan logistik regu bersama
 */
function checkGroupReadiness() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const reguSheet = ss.getSheetByName('Status_Regu');
  const ui = SpreadsheetApp.getUi();
  
  if (!reguSheet) {
    ui.alert('Error ❌', 'Sheet Status_Regu tidak ditemukan.', ui.ButtonSet.OK);
    return;
  }
  
  const lastRow = reguSheet.getLastRow();
  if (lastRow <= 1) {
    ui.alert('Info 💡', 'Belum ada data barang regu.', ui.ButtonSet.OK);
    return;
  }
  
  const data = reguSheet.getRange(2, 1, lastRow - 1, 6).getValues();
  let siapCount = 0;
  const belumSiapList = [];
  const missingPicList = [];
  
  for (let i = 0; i < data.length; i++) {
    const barang = data[i][1];
    const status = data[i][3];
    const pic = data[i][4];
    
    if (status === 'Sudah Siap') {
      siapCount++;
    } else {
      belumSiapList.push('- ' + barang + ' (' + status + ')');
    }
    
    if (!pic || pic.trim() === '') {
      missingPicList.push('- ' + barang);
    }
  }
  
  let msg = '📊 RINGKASAN LOGISTIK REGU CM3105:\\n\\n';
  msg += '✅ Sudah Siap: ' + siapCount + ' dari ' + data.length + ' barang (' + Math.round((siapCount / data.length) * 100) + '%)\\n\\n';
  
  if (belumSiapList.length > 0) {
    msg += '⚠️ Barang Belum Siap:\\n' + belumSiapList.join('\\n') + '\\n\\n';
  } else {
    msg += '🎉 Sempurna! Semua peralatan regu sudah siap!\\n\\n';
  }
  
  if (missingPicList.length > 0) {
    msg += '👤 Belum Ada PIC Penanggung Jawab:\\n' + missingPicList.join('\\n') + '\\n';
  }
  
  ui.alert('KEMBARA Audit Logistik 🧭', msg, ui.ButtonSet.OK);
}

/**
 * Menampilkan dialog bantuan tentang sinkronisasi real-time
 */
function showHelpDialog() {
  const ui = SpreadsheetApp.getUi();
  const msg = 'SINKRONISASI REAL-TIME KEMBARA 🧭\\n\\n' +
              '1. Dari Aplikasi ke Google Sheet:\\n' +
              'Setiap kali Anda men-checklist, mengubah PIC, atau mengedit catatan di dashboard aplikasi, perubahan tersebut akan langsung tersimpan ke Google Sheet ini dalam waktu 2 detik (Auto-sync debounced).\\n\\n' +
              '2. Dari Google Sheet ke Aplikasi:\\n' +
              'Aplikasi dashboard KEMBARA dilengkapi dengan fitur "Auto-polling Real-time" setiap 10 detik. Jika Anda mengubah status, menulis PIC, atau mengubah nilai di Google Sheet ini secara manual, aplikasi akan mendeteksinya dalam waktu maksimal 10 detik dan memperbarui tampilan dashboard secara otomatis tanpa perlu me-reload halaman!\\n\\n' +
              '3. Gunakan tombol "🎨 Format & Percantik Tabel" di menu ini kapan saja untuk memformat tampilan sheet agar tetap rapi dan indah.';
  ui.alert('Petunjuk Sinkronisasi', msg, ui.ButtonSet.OK);
}

/**
 * API ENDPOINTS FOR AUTOMATIC REAL-TIME SYNC BRIDGE
 * doGet & doPost handle incoming fetch calls from the KEMBARA dashboard.
 */
function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // Read Status_Individu
    const individuSheet = ss.getSheetByName('Status_Individu');
    const checklists = [];
    if (individuSheet) {
      const lastRow = individuSheet.getLastRow();
      if (lastRow > 1) {
        const data = individuSheet.getRange(2, 1, lastRow - 1, 7).getValues();
        for (let i = 0; i < data.length; i++) {
          checklists.push({
            memberName: data[i][0],
            itemId: data[i][3],
            checked: data[i][6] === true || data[i][6] === 'TRUE'
          });
        }
      }
    }
    
    // Read Status_Regu
    const reguSheet = ss.getSheetByName('Status_Regu');
    const groupItems = [];
    if (reguSheet) {
      const lastRow = reguSheet.getLastRow();
      if (lastRow > 1) {
        const data = reguSheet.getRange(2, 1, lastRow - 1, 6).getValues();
        for (let i = 0; i < data.length; i++) {
          groupItems.push({
            id: data[i][0],
            name: data[i][1],
            qty: data[i][2],
            status: data[i][3] || 'Belum Siap',
            pic: data[i][4] || '',
            notes: data[i][5] || ''
          });
        }
      }
    }
    
    return ContentService.createTextOutput(JSON.stringify({
      status: 'success',
      checklists: checklists,
      groupItems: groupItems
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    const postData = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // Write Status_Individu
    const individuSheet = ss.getSheetByName('Status_Individu');
    if (individuSheet && postData.checklists) {
      const checklistMap = {};
      postData.checklists.forEach(function(c) {
        checklistMap[c.memberName + '_' + c.itemId] = c.checked;
      });
      
      const lastRow = individuSheet.getLastRow();
      if (lastRow > 1) {
        const range = individuSheet.getRange(2, 1, lastRow - 1, 7);
        const values = range.getValues();
        for (let i = 0; i < values.length; i++) {
          const key = values[i][0] + '_' + values[i][3];
          if (checklistMap[key] !== undefined) {
            values[i][6] = checklistMap[key] ? 'TRUE' : 'FALSE';
          }
        }
        range.setValues(values);
      }
    }
    
    // Write Status_Regu
    const reguSheet = ss.getSheetByName('Status_Regu');
    if (reguSheet && postData.groupItems) {
      const groupMap = {};
      postData.groupItems.forEach(function(item) {
        groupMap[item.id] = item;
      });
      
      const lastRow = reguSheet.getLastRow();
      if (lastRow > 1) {
        const range = reguSheet.getRange(2, 1, lastRow - 1, 6);
        const values = range.getValues();
        for (let i = 0; i < values.length; i++) {
          const id = values[i][0];
          if (groupMap[id]) {
            values[i][2] = groupMap[id].qty || '';
            values[i][3] = groupMap[id].status || 'Belum Siap';
            values[i][4] = groupMap[id].pic || '';
            values[i][5] = groupMap[id].notes || '';
          }
        }
        range.setValues(values);
      }
    }
    
    // format automatically
    formatSheetBeautifullyWithoutAlert();
    
    return ContentService.createTextOutput(JSON.stringify({
      status: 'success'
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: 'error',
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Format helper that does not show popup dialog (for background sync tasks).
 */
function formatSheetBeautifullyWithoutAlert() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // 1. Format Status_Individu
  const individuSheet = ss.getSheetByName('Status_Individu');
  if (individuSheet) {
    const lastRow = individuSheet.getLastRow();
    if (lastRow > 1) {
      individuSheet.getRange('A1:G1')
        .setBackground('#0f172a')
        .setFontColor('#ffffff')
        .setFontWeight('bold')
        .setHorizontalAlignment('center');
      
      individuSheet.getRange(1, 1, lastRow, 7).setFontFamily('Arial');
      
      const statusRange = individuSheet.getRange(2, 7, lastRow - 1, 1);
      const values = statusRange.getValues();
      for (let i = 0; i < values.length; i++) {
        const cell = statusRange.getCell(i + 1, 1);
        const val = values[i][0].toString().toUpperCase();
        if (val === 'TRUE') {
          cell.setBackground('#d1fae5').setFontColor('#065f46').setFontWeight('bold');
        } else {
          cell.setBackground('#fee2e2').setFontColor('#991b1b').setFontWeight('bold');
        }
      }
      
      individuSheet.getRange(1, 1, lastRow, 7)
        .setBorder(true, true, true, true, true, true, '#e2e8f0', SpreadsheetApp.BorderStyle.SOLID);
    }
  }
  
  // 2. Format Status_Regu
  const reguSheet = ss.getSheetByName('Status_Regu');
  if (reguSheet) {
    const lastRow = reguSheet.getLastRow();
    if (lastRow > 1) {
      reguSheet.getRange('A1:F1')
        .setBackground('#1e1b4b')
        .setFontColor('#ffffff')
        .setFontWeight('bold')
        .setHorizontalAlignment('center');
      
      reguSheet.getRange(1, 1, lastRow, 6).setFontFamily('Arial');
      
      const statusRange = reguSheet.getRange(2, 4, lastRow - 1, 1);
      const values = statusRange.getValues();
      for (let i = 0; i < values.length; i++) {
        const cell = statusRange.getCell(i + 1, 1);
        applyReguFormatting(cell, values[i][0].toString());
      }
      
      reguSheet.getRange(1, 1, lastRow, 6)
        .setBorder(true, true, true, true, true, true, '#e2e8f0', SpreadsheetApp.BorderStyle.SOLID);
    }
  }
}
`;

