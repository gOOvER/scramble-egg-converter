import * as vscode from 'vscode';
import * as path from 'path';
import { convertJsonToV3, upgradeYamlToV3, convertYamlToPterodactyl, convertJsonToPterodactyl } from './converter';

export function activate(context: vscode.ExtensionContext) {

  // Convert a single JSON egg file → YAML (PLCN_v3)
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.jsonToYaml', async (uri?: vscode.Uri) => {
      const fileUri = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!fileUri) {
        vscode.window.showErrorMessage('No file selected.');
        return;
      }

      try {
        const bytes = await vscode.workspace.fs.readFile(fileUri);
        const jsonText = Buffer.from(bytes).toString('utf-8');
        const yamlText = convertJsonToV3(jsonText);

        const yamlUri = fileUri.with({ path: fileUri.path.replace(/\.json$/, '.yaml') });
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

  // Upgrade an existing YAML egg file to PLCN_v3 in-place
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.upgradeToV3', async (uri?: vscode.Uri) => {
      const fileUri = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!fileUri) {
        vscode.window.showErrorMessage('No file selected.');
        return;
      }

      try {
        const bytes = await vscode.workspace.fs.readFile(fileUri);
        const yamlText = Buffer.from(bytes).toString('utf-8');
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

  // Convert a Pelican egg (YAML or JSON) to Pterodactyl JSON (PTDL_v2)
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.toPterodactyl', async (uri?: vscode.Uri) => {
      const fileUri = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!fileUri) {
        vscode.window.showErrorMessage('No file selected.');
        return;
      }

      try {
        const bytes = await vscode.workspace.fs.readFile(fileUri);
        const text = Buffer.from(bytes).toString('utf-8');
        const ext = path.extname(fileUri.fsPath).toLowerCase();

        let jsonText: string;
        let outUri: vscode.Uri;

        if (ext === '.json') {
          jsonText = convertJsonToPterodactyl(text);
          // Overwriting the source JSON – ask for confirmation
          const choice = await vscode.window.showWarningMessage(
            `Overwrite ${path.basename(fileUri.fsPath)} with Pterodactyl PTDL_v2?`,
            'Yes', 'Cancel'
          );
          if (choice !== 'Yes') { return; }
          outUri = fileUri;
        } else {
          jsonText = convertYamlToPterodactyl(text);
          outUri = fileUri.with({ path: fileUri.path.replace(/\.(yaml|yml)$/i, '.json') });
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

  // Convert ALL JSON eggs in the workspace to PLCN_v3 YAML (batch)
  context.subscriptions.push(
    vscode.commands.registerCommand('scrambleEgg.convertAll', async () => {
      if (!vscode.workspace.workspaceFolders) {
        vscode.window.showErrorMessage('No workspace folder open.');
        return;
      }

      const jsonFiles = await vscode.workspace.findFiles('**/*.json', '**/node_modules/**');
      let converted = 0;
      let skipped = 0;

      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Converting egg files…', cancellable: false },
        async (progress) => {
          for (const jsonUri of jsonFiles) {
            progress.report({ message: path.basename(jsonUri.fsPath) });
            try {
              const bytes = await vscode.workspace.fs.readFile(jsonUri);
              const jsonText = Buffer.from(bytes).toString('utf-8');
              const yamlText = convertJsonToV3(jsonText);

              const yamlUri = jsonUri.with({ path: jsonUri.path.replace(/\.json$/, '.yaml') });
              await vscode.workspace.fs.writeFile(yamlUri, Buffer.from(yamlText, 'utf-8'));
              await vscode.workspace.fs.delete(jsonUri);
              converted++;
            } catch {
              skipped++;
            }
          }
        }
      );

      vscode.window.showInformationMessage(
        `Done: ${converted} egg(s) converted to PLCN_v3, ${skipped} non-egg file(s) skipped.`
      );
    })
  );
}

export function deactivate() { }
