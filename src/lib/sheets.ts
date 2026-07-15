import { IndividualChecklist, GroupItem, MEMBERS, INDIVIDUAL_ITEMS, INITIAL_GROUP_ITEMS } from '../types';

const SPREADSHEET_TITLE = 'Monitoring Persiapan KEMBARA CM3105';

export interface SyncResult {
  spreadsheetId: string;
  checklists: IndividualChecklist[];
  groupItems: GroupItem[];
}

/**
 * Searches user's Google Drive for the existing spreadsheet.
 */
export async function searchSpreadsheet(accessToken: string): Promise<string | null> {
  const query = encodeURIComponent(`name = '${SPREADSHEET_TITLE}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`;
  
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('Failed to search spreadsheet:', errText);
      return null;
    }

    const data = await res.json();
    if (data.files && data.files.length > 0) {
      return data.files[0].id;
    }
    return null;
  } catch (error) {
    console.error('Error searching spreadsheet:', error);
    return null;
  }
}

/**
 * Creates a new spreadsheet with the correct sheets and writes headers + initial data.
 */
export async function createSpreadsheet(accessToken: string): Promise<string> {
  const createUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
  const body = {
    properties: {
      title: SPREADSHEET_TITLE,
    },
    sheets: [
      {
        properties: {
          title: 'Status_Individu',
          gridProperties: {
            frozenRowCount: 1,
          },
        },
      },
      {
        properties: {
          title: 'Status_Regu',
          gridProperties: {
            frozenRowCount: 1,
          },
        },
      },
    ],
  };

  const res = await fetch(createUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create spreadsheet: ${errText}`);
  }

  const sheetData = await res.json();
  const spreadsheetId = sheetData.spreadsheetId;

  // Now, populate initial data using batchUpdate values
  await populateInitialData(accessToken, spreadsheetId);

  return spreadsheetId;
}

/**
 * Populates newly created sheet with headers and default items
 */
async function populateInitialData(accessToken: string, spreadsheetId: string): Promise<void> {
  // Construct Status_Individu rows
  const individualHeaders = ['Nama', 'Kategori', 'SubKategori', 'ID_Barang', 'Nama_Barang', 'Qty', 'Status_Siap'];
  const individualRows = [individualHeaders];

  for (const member of MEMBERS) {
    for (const item of INDIVIDUAL_ITEMS) {
      individualRows.push([
        member,
        item.category,
        item.subCategory,
        item.id,
        item.name,
        item.qty || '',
        'FALSE'
      ]);
    }
  }

  // Construct Status_Regu rows
  const groupHeaders = ['ID_Barang', 'Nama_Barang', 'Qty', 'Status', 'PIC', 'Catatan'];
  const groupRows = [groupHeaders];

  for (const item of INITIAL_GROUP_ITEMS) {
    groupRows.push([
      item.id,
      item.name,
      item.qty || '',
      item.status,
      item.pic,
      item.notes
    ]);
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`;
  const body = {
    valueInputOption: 'USER_ENTERED',
    data: [
      {
        range: 'Status_Individu!A1:G229',
        values: individualRows,
      },
      {
        range: 'Status_Regu!A1:F12',
        values: groupRows,
      }
    ]
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to populate initial sheet data: ${errText}`);
  }
}

/**
 * Fetches checklists and group items from Google Sheets.
 */
export async function fetchSpreadsheetData(accessToken: string, spreadsheetId: string): Promise<{ checklists: IndividualChecklist[], groupItems: GroupItem[] }> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?ranges=Status_Individu!A2:G300&ranges=Status_Regu!A2:F50`;
  
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch spreadsheet data: ${errText}`);
  }

  const data = await res.json();
  const valueRanges = data.valueRanges;

  const checklists: IndividualChecklist[] = [];
  const groupItems: GroupItem[] = [];

  // Parse Status_Individu
  const individualValues = valueRanges[0]?.values || [];
  for (const row of individualValues) {
    if (row.length >= 7) {
      const memberName = row[0];
      const itemId = row[3];
      const checked = row[6] === 'TRUE';
      
      checklists.push({
        memberName,
        itemId,
        checked,
      });
    }
  }

  // Parse Status_Regu
  const groupValues = valueRanges[1]?.values || [];
  for (const row of groupValues) {
    if (row.length >= 2) {
      const id = row[0];
      const name = row[1];
      const qty = row[2] || '';
      const status = (row[3] as any) || 'Belum Siap';
      const pic = row[4] || '';
      const notes = row[5] || '';

      groupItems.push({
        id,
        name,
        qty,
        status,
        pic,
        notes,
      });
    }
  }

  return { checklists, groupItems };
}

/**
 * Saves both checklists and group items back to Google Sheets in one batch operation.
 */
export async function saveSpreadsheetData(
  accessToken: string,
  spreadsheetId: string,
  checklists: IndividualChecklist[],
  groupItems: GroupItem[]
): Promise<void> {
  // Construct Status_Individu rows (starting from row 2)
  const individualValues: any[][] = [];
  for (const member of MEMBERS) {
    for (const item of INDIVIDUAL_ITEMS) {
      const match = checklists.find(c => c.memberName === member && c.itemId === item.id);
      const isChecked = match ? match.checked : false;

      individualValues.push([
        member,
        item.category,
        item.subCategory,
        item.id,
        item.name,
        item.qty || '',
        isChecked ? 'TRUE' : 'FALSE'
      ]);
    }
  }

  // Construct Status_Regu rows
  const groupValues: any[][] = [];
  for (const item of groupItems) {
    groupValues.push([
      item.id,
      item.name,
      item.qty || '',
      item.status,
      item.pic,
      item.notes
    ]);
  }

  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`;
  const body = {
    valueInputOption: 'USER_ENTERED',
    data: [
      {
        range: 'Status_Individu!A2:G229',
        values: individualValues,
      },
      {
        range: 'Status_Regu!A2:F12',
        values: groupValues,
      }
    ]
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to save spreadsheet data: ${errText}`);
  }
}

/**
 * Fetches checklists and group items from Google Sheets via the Apps Script Web App URL.
 */
export async function fetchFromWebApp(webAppUrl: string): Promise<{ checklists: IndividualChecklist[], groupItems: GroupItem[] } | null> {
  try {
    const res = await fetch(webAppUrl);
    if (!res.ok) {
      console.error('Failed to fetch from Web App:', res.statusText);
      return null;
    }
    const data = await res.json();
    if (data && data.status === 'success') {
      return {
        checklists: data.checklists || [],
        groupItems: data.groupItems || []
      };
    }
    return null;
  } catch (error) {
    console.error('Error fetching from Web App:', error);
    return null;
  }
}

/**
 * Saves checklists and group items to Google Sheets via the Apps Script Web App URL.
 */
export async function saveToWebApp(webAppUrl: string, checklists: IndividualChecklist[], groupItems: GroupItem[]): Promise<boolean> {
  try {
    // We use mode: 'no-cors' to completely bypass CORS preflight and redirect block policies.
    // Apps Script doPost will execute on Google servers and save data to Google Sheet.
    // Since the redirect will return an opaque response (status 0), we assume success if no network/CORS exception is thrown.
    await fetch(webAppUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain',
      },
      body: JSON.stringify({ checklists, groupItems })
    });
    return true;
  } catch (error) {
    console.error('Error saving to Web App:', error);
    return false;
  }
}

