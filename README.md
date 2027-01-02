# Lumo Agents 0.1

Open index.html in Edge or Chrome and select Run workflow. The fictional meeting notes produce three checklist items. Expand a step in Step history to inspect the result. The built-in demo uses text rules, so no AI model or account is required.

## Build a sequence
Replace the input and add, remove or reorder cards. Use the arrows on mobile. Each step consumes the previous result. Empty results stop the run. Action items accepts lines prefixed by TODO:, Action: or Task:. Key sentences returns the first three sentences. Up to 25 steps are supported.

Save workflow downloads JSON including private text, prompts and model names. Review files before sharing or running. Import restores only source text and supported step fields (type, model and prompt), excluding any schedule or unknown metadata. If a file is still being read, choosing another file, editing/resetting the workflow, starting a run or scheduling a run prevents the older import from replacing your work; select the file again to retry. Save result downloads the current output. Save it before editing. Changes to source text, steps or model settings clear the previous result and step history until you run again. Closing the tab loses unsaved work. A scheduled run happens once in this tab at the selected local time. Closing or refreshing cancels it. Sleeping devices and browser throttling may delay it.

## Optional local AI
Install Python 3.10+ and Ollama, download a locally runnable model and start Ollama. On Windows extract the ZIP and double-click Start-Agents.cmd. On other platforms run python3 agents.py. Open http://127.0.0.1:18764/ if the browser does not open. Keep the console open, then press Ctrl+C to stop it.

Select Local AI to append a step. Choose an installed model and edit its instruction. If Ollama starts later or you download another model, select **Refresh models** in the Local models section without reloading or losing the workflow. The selected model is retained; a model missing from the latest list is labelled as not currently listed. Choose an available model before running. Refresh is unavailable in the standalone HTML demo and while running or scheduling. For example, use one model to extract claims from supplied research notes and another to flag missing evidence. Model steps send the previous output and instruction to Ollama on port 11434. Check the model runs locally before handling sensitive data. No web retrieval, shell execution, paid provider integration or background service. Check model answers independently.

Model inputs are limited to 24,000 characters per step (also checked by the local companion) and outputs to 1,024 generated tokens. Counts use available Ollama counters for completed requests. Local API fees exclude hardware, downloads and electricity. Cancelling a browser request may not immediately stop model computation.

## Contributing
Run node test.cjs and python -m unittest -v. Tests cover text transformations, workflow validation, model-list refresh without losing a draft or result, out-of-order workflow imports, and a simulated Ollama connection. Report bugs with fictional source text, step order, expected result, browser and OS. Include a regression test for changes.

MIT licence.
