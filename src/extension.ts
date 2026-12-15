import * as vscode from 'vscode';
import * as path from 'path';
import {
  convertJsonToV3,
  upgradeYamlToV3,
  convertYamlToPterodactyl,
  convertJsonToPterodactyl,
  convertToCalagopus,
  isPelicanEgg,
} from './converter';

const MAX_EGG_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB DoS guard
const BATCH_EXCLUDE_GLOB = '**/{node_modules,dist,out,.git,vendor}/**';

async function readTextFileSafe(uri: vscode.Uri): Promise<string> {
  const stat = await vscode.workspace.fs.stat(uri);
  if (stat.size > MAX_EGG_FILE_BYTES) {
    throw new Error(
      `File "${path.basename(uri.fsPath)}" exceeds the maximum supported egg size (${MAX_EGG_FILE_BYTES / (1024 * 1024)} MiB).`
    );
  }
  const bytes = await vscode.workspace.fs.readFile(uri);
  return Buffer.from(bytes).toString('utf-8');
}

async function fileExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

export function activate(context: vscode.ExtensionContext) {
  const outputChannel = vscode.window.createOutputChannel('Scramble Egg Converter');
  context.subscriptions.push(outputChannel);

  // Convert a single JSON egg file → Pelican YAML (PLCN_v3)
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.jsonToYaml', async (uri?: vscode.Uri) => {
      const fileUri = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!fileUri) {
        vscode.window.showErrorMessage('No file selected.');
        return;
      }

      const ext = path.extname(fileUri.fsPath).toLowerCase();
      if (ext !== '.json') {
        vscode.window.showErrorMessage('Selected file is not a .json file.');
        return;
      }

      try {
        const jsonText = await readTextFileSafe(fileUri);
        const yamlText = convertJsonToV3(jsonText);

        const yamlUri = fileUri.with({ path: fileUri.path.replace(/\.json$/i, '.yaml') });
        if (await fileExists(yamlUri)) {
          const overwrite = await vscode.window.showWarningMessage(
            `${path.basename(yamlUri.fsPath)} already exists. Overwrite?`,
            { modal: true },
            'Overwrite'
          );
          if (overwrite !== 'Overwrite') { return; }
        }

        await vscode.workspace.fs.writeFile(yamlUri, Buffer.from(yamlText, 'utf-8'));

        const choice = await vscode.window.showInformationMessage(
          `Created ${path.basename(yamlUri.fsPath)}. Delete original JSON?`,
          'Yes', 'No'
        );
        if (choice === 'Yes') {
          await vscode.workspace.fs.delete(fileUri);
        }

        await vscode.window.showTextDocument(yamlUri);
      } catch (err) {
        vscode.window.showErrorMessage(`Conversion failed: ${(err as Error).message}`);
      }
    })
  );

  // Upgrade an existing YAML egg file (.yaml / .yml) to PLCN_v3 in-place
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.upgradeToV3', async (uri?: vscode.Uri) => {
      const fileUri = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!fileUri) {
        vscode.window.showErrorMessage('No file selected.');
        return;
      }

      const ext = path.extname(fileUri.fsPath).toLowerCase();
      if (ext !== '.yaml' && ext !== '.yml') {
        vscode.window.showErrorMessage('Selected file is not a .yaml or .yml file.');
        return;
      }

      try {
        const yamlText = await readTextFileSafe(fileUri);
        const updatedYaml = upgradeYamlToV3(yamlText);

        await vscode.workspace.fs.writeFile(fileUri, Buffer.from(updatedYaml, 'utf-8'));
        vscode.window.showInformationMessage(
          `Upgraded ${path.basename(fileUri.fsPath)} to PLCN_v3.`
        );
      } catch (err) {
        vscode.window.showErrorMessage(`Upgrade failed: ${(err as Error).message}`);
      }
    })
  );

  // Convert a Pelican/Pterodactyl egg (YAML or JSON) to Pterodactyl JSON (PTDL_v2, v1 & v2 compatible)
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.toPterodactyl', async (uri?: vscode.Uri) => {
      const fileUri = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!fileUri) {
        vscode.window.showErrorMessage('No file selected.');
        return;
      }

      const ext = path.extname(fileUri.fsPath).toLowerCase();
      if (ext !== '.json' && ext !== '.yaml' && ext !== '.yml') {
        vscode.window.showErrorMessage('Selected file must be a .yaml, .yml, or .json file.');
        return;
      }

      try {
        const text = await readTextFileSafe(fileUri);
        let jsonText: string;
        let outUri: vscode.Uri;

        if (ext === '.json') {
          jsonText = convertJsonToPterodactyl(text);
          const choice = await vscode.window.showWarningMessage(
            `Overwrite ${path.basename(fileUri.fsPath)} with Pterodactyl PTDL_v2?`,
            { modal: true },
            'Overwrite'
          );
          if (choice !== 'Overwrite') { return; }
          outUri = fileUri;
        } else {
          jsonText = convertYamlToPterodactyl(text);
          outUri = fileUri.with({ path: fileUri.path.replace(/\.(yaml|yml)$/i, '.json') });
          if (await fileExists(outUri)) {
            const overwrite = await vscode.window.showWarningMessage(
              `${path.basename(outUri.fsPath)} already exists. Overwrite?`,
              { modal: true },
              'Overwrite'
            );
            if (overwrite !== 'Overwrite') { return; }
          }
        }

        await vscode.workspace.fs.writeFile(outUri, Buffer.from(jsonText, 'utf-8'));
        await vscode.window.showTextDocument(outUri);
        vscode.window.showInformationMessage(
          `Created ${path.basename(outUri.fsPath)} (Pterodactyl PTDL_v2).`
        );
      } catch (err) {
        vscode.window.showErrorMessage(`Conversion failed: ${(err as Error).message}`);
      }
    })
  );

  // Convert any egg (Pelican, Pterodactyl, or Calagopus) to Calagopus JSON
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.toCalagopus', async (uri?: vscode.Uri) => {
      const fileUri = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!fileUri) {
        vscode.window.showErrorMessage('No file selected.');
        return;
      }

      const ext = path.extname(fileUri.fsPath).toLowerCase();
      if (ext !== '.json' && ext !== '.yaml' && ext !== '.yml') {
        vscode.window.showErrorMessage('Selected file must be a .yaml, .yml, or .json file.');
        return;
      }

      try {
        const text = await readTextFileSafe(fileUri);
        const jsonText = convertToCalagopus(text);

        let outUri: vscode.Uri;
        if (ext === '.json') {
          const choice = await vscode.window.showWarningMessage(
            `Overwrite ${path.basename(fileUri.fsPath)} with Calagopus ExportedNestEgg JSON?`,
            { modal: true },
            'Overwrite'
          );
          if (choice !== 'Overwrite') { return; }
          outUri = fileUri;
        } else {
          outUri = fileUri.with({ path: fileUri.path.replace(/\.(yaml|yml)$/i, '.json') });
          if (await fileExists(outUri)) {
            const overwrite = await vscode.window.showWarningMessage(
              `${path.basename(outUri.fsPath)} already exists. Overwrite?`,
              { modal: true },
              'Overwrite'
            );
            if (overwrite !== 'Overwrite') { return; }
          }
        }

        await vscode.workspace.fs.writeFile(outUri, Buffer.from(jsonText, 'utf-8'));
        await vscode.window.showTextDocument(outUri);
        vscode.window.showInformationMessage(
          `Created ${path.basename(outUri.fsPath)} (Calagopus JSON).`
        );
      } catch (err) {
        vscode.window.showErrorMessage(`Conversion failed: ${(err as Error).message}`);
      }
    })
  );

  // Convert ALL JSON eggs in the workspace to PLCN_v3 YAML (batch)
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.convertAll', async () => {
      if (!vscode.workspace.workspaceFolders) {
        vscode.window.showErrorMessage('No workspace folder open.');
        return;
      }

      const mode = await vscode.window.showWarningMessage(
        'Convert all JSON egg files in this workspace to Pelican PLCN_v3 YAML?',
        { modal: true },
        'Convert & Keep JSONs',
        'Convert & Delete JSONs'
      );
      if (!mode) { return; }
      const deleteOriginals = mode === 'Convert & Delete JSONs';

      const jsonFiles = await vscode.workspace.findFiles('**/*.json', BATCH_EXCLUDE_GLOB);
      let converted = 0;
      let skipped = 0;
      const errors: string[] = [];

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Converting JSON egg files to PLCN_v3…',
          cancellable: true,
        },
        async (progress, token) => {
          const total = jsonFiles.length;
          for (let i = 0; i < total; i++) {
            if (token.isCancellationRequested) { break; }
            const jsonUri = jsonFiles[i];
            const relPath = vscode.workspace.asRelativePath(jsonUri);
            progress.report({
              message: `${relPath} (${i + 1}/${total})`,
              increment: total > 0 ? 100 / total : 0,
            });

            let parsed: unknown;
            let jsonText: string;
            try {
              jsonText = await readTextFileSafe(jsonUri);
              parsed = JSON.parse(jsonText);
            } catch {
              skipped++;
              continue;
            }

            if (!isPelicanEgg(parsed)) {
              skipped++;
              continue;
            }

            try {
              const yamlText = convertJsonToV3(jsonText);
              const yamlUri = jsonUri.with({ path: jsonUri.path.replace(/\.json$/i, '.yaml') });
              await vscode.workspace.fs.writeFile(yamlUri, Buffer.from(yamlText, 'utf-8'));
              if (deleteOriginals) {
                await vscode.workspace.fs.delete(jsonUri);
              }
              converted++;
            } catch (err) {
              errors.push(`${relPath}: ${(err as Error).message}`);
            }
          }
        }
      );

      if (errors.length > 0) {
        outputChannel.clear();
        outputChannel.appendLine('Batch conversion errors:');
        for (const msg of errors) {
          outputChannel.appendLine(`  - ${msg}`);
        }
        outputChannel.show(true);
        vscode.window.showWarningMessage(
          `Done: ${converted} converted, ${skipped} skipped, ${errors.length} failed. See Output panel for details.`
        );
      } else {
        vscode.window.showInformationMessage(
          `Done: ${converted} egg(s) converted to PLCN_v3, ${skipped} non-egg file(s) skipped.`
        );
      }
    })
  );

  // Upgrade ALL YAML eggs (.yaml / .yml) in the workspace to PLCN_v3 in-place (batch)
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.upgradeAllYaml', async () => {
      if (!vscode.workspace.workspaceFolders) {
        vscode.window.showErrorMessage('No workspace folder open.');
        return;
      }

      const confirm = await vscode.window.showWarningMessage(
        'Upgrade all YAML egg files (.yaml / .yml) in this workspace to Pelican PLCN_v3 in-place?',
        { modal: true },
        'Upgrade All'
      );
      if (confirm !== 'Upgrade All') { return; }

      const yamlFiles = await vscode.workspace.findFiles('**/*.{yaml,yml}', BATCH_EXCLUDE_GLOB);
      let upgraded = 0;
      let skipped = 0;
      const errors: string[] = [];

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Upgrading YAML egg files to PLCN_v3…',
          cancellable: true,
        },
        async (progress, token) => {
          const total = yamlFiles.length;
          for (let i = 0; i < total; i++) {
            if (token.isCancellationRequested) { break; }
            const yamlUri = yamlFiles[i];
            const relPath = vscode.workspace.asRelativePath(yamlUri);
            progress.report({
              message: `${relPath} (${i + 1}/${total})`,
              increment: total > 0 ? 100 / total : 0,
            });

            try {
              const yamlText = await readTextFileSafe(yamlUri);
              const updatedYaml = upgradeYamlToV3(yamlText);
              await vscode.workspace.fs.writeFile(yamlUri, Buffer.from(updatedYaml, 'utf-8'));
              upgraded++;
            } catch (err) {
              const msg = (err as Error).message;
              if (msg.startsWith('Not a valid Pelican egg file')) {
                skipped++;
              } else {
                errors.push(`${relPath}: ${msg}`);
              }
            }
          }
        }
      );

      if (errors.length > 0) {
        outputChannel.clear();
        outputChannel.appendLine('Batch YAML upgrade errors:');
        for (const msg of errors) {
          outputChannel.appendLine(`  - ${msg}`);
        }
        outputChannel.show(true);
        vscode.window.showWarningMessage(
          `Done: ${upgraded} upgraded, ${skipped} skipped, ${errors.length} failed. See Output panel for details.`
        );
      } else {
        vscode.window.showInformationMessage(
          `Done: ${upgraded} YAML egg(s) upgraded to PLCN_v3, ${skipped} non-egg file(s) skipped.`
        );
      }
    })
  );
}

export function deactivate() { }
