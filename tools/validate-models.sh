#!/usr/bin/env bash
# Перевірка синтаксису моделей: Structurizr CLI (validate) і PlantUML (-checkonly).
# Шляхи задаються змінними STRUCTURIZR_CLI (structurizr.sh) і PLANTUML_JAR.
set -euo pipefail
root="${1:-.}"
"${STRUCTURIZR_CLI:?set STRUCTURIZR_CLI to structurizr.sh}" validate -workspace "$root/model/workspace.dsl"
java -jar "${PLANTUML_JAR:?set PLANTUML_JAR to plantuml.jar}" -checkonly "$root/model/domain.puml"
echo "models: OK"
