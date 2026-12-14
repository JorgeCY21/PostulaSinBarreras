from graphlib import TopologicalSorter
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Text = Annotated[str, Field(min_length=1, max_length=1800)]
Key = Annotated[str, Field(pattern=r"^[A-Za-z][A-Za-z0-9_-]{0,63}$")]
Scalar = str | int | bool


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Source(Closed):
    page: Annotated[int, Field(ge=1, le=30)]
    excerpt: Text


class Option(Closed):
    value: Key
    label: Text


class Question(Closed):
    id: Key
    type: Literal["enum", "boolean", "integer", "string"]
    label: Text
    options: list[Option] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def validate_options(self):
        values = {option.value for option in self.options}
        if bool(values) != (self.type == "enum") or len(values) != len(self.options):
            raise ValueError("Opciones de pregunta inválidas")
        return self

    def accepts(self, value):
        if self.type == "enum":
            return type(value) is str and any(
                option.value == value for option in self.options
            )
        if self.type == "string":
            return type(value) is str and 0 < len(value) <= 120
        return type(value) is (bool if self.type == "boolean" else int)


class Leaf(Closed):
    op: Literal["EQ", "NEQ", "GT", "GTE", "LT", "LTE", "IN", "EXISTS"]
    field: Key
    value: Scalar | list[Scalar] | None = None


class Group(Closed):
    op: Literal["AND", "OR"]
    args: list[Annotated["Leaf | Group", Field(discriminator="op")]] = Field(
        min_length=1, max_length=100
    )


Condition = Annotated[Leaf | Group, Field(discriminator="op")]

Stage = Literal["DOCUMENTS", "SCREENING", "EXAM", "INTERVIEW", "RESULTS", "OTHER"]
STAGES = ("DOCUMENTS", "SCREENING", "EXAM", "INTERVIEW", "RESULTS", "OTHER")
INSTITUTION_QUESTION = "institution_type"


class KeyDetail(Closed):
    label: Annotated[str, Field(min_length=1, max_length=80)]
    source: Source


class StageGate(Closed):
    stage: Stage
    source: Source


class Requirement(Closed):
    id: Key
    title: Text
    type: Literal["DOCUMENT", "ACTION", "CONDITION", "INFORMATION"]
    mandatory: bool
    stage: Stage | None = None
    institution_scope: Literal["PUBLIC", "PRIVATE", "ANY", "UNSPECIFIED"] = (
        "UNSPECIFIED"
    )
    key_details: list[KeyDetail] = Field(default_factory=list, max_length=8)
    simple_instruction: Text
    steps: list[Annotated[str, Field(min_length=1, max_length=240)]] = Field(
        default_factory=list, max_length=4
    )
    condition: Condition | None
    sources: list[Source] = Field(max_length=8)
    dependencies: list[Key] = Field(default_factory=list, max_length=30)
    required_fields: list[Text] = Field(default_factory=list, max_length=20)
    verification_status: Literal["UNREVIEWED", "NEEDS_REVIEW", "TEXT_MATCHED"] = (
        "UNREVIEWED"
    )

    def instruction_for_audio(self):
        return " ".join([self.simple_instruction, *self.steps])


class Deadline(Closed):
    label: Text
    literal: Text
    iso: Annotated[str, Field(max_length=40)] | None = None
    sources: list[Source] = Field(min_length=1, max_length=8)


class DocumentLink(Closed):
    url: Annotated[str, Field(max_length=2048)]
    page: Annotated[int, Field(ge=1, le=30)]


class Procedure(Closed):
    schema_version: Literal["1.0"]
    title: Text
    institution: Text | None
    description: Text | None = None
    official_url: None = None
    document_links: list[DocumentLink] | None = Field(default=None, max_length=50)
    stage_order: list[Stage] = Field(default_factory=list, max_length=6)
    stage_gates: list[StageGate] = Field(default_factory=list, max_length=6)
    questions: list[Question] = Field(max_length=25)
    requirements: list[Requirement] = Field(min_length=1, max_length=60)
    dates: list[Deadline] = Field(max_length=20)
    warnings: list[Text] = Field(max_length=30)

    @model_validator(mode="after")
    def validate_graph(self):
        questions = {question.id: question for question in self.questions}
        if len(set(self.stage_order)) != len(self.stage_order) or len(
            {gate.stage for gate in self.stage_gates}
        ) != len(self.stage_gates):
            raise ValueError("Etapas duplicadas")
        requirements = {item.id: item.dependencies for item in self.requirements}
        if len(questions) != len(self.questions) or len(requirements) != len(
            self.requirements
        ):
            raise ValueError("Identificadores duplicados")
        for item in self.requirements:
            if set(item.dependencies) - requirements.keys():
                raise ValueError("Dependencia inexistente")
            pending = [(item.condition, 1)] if item.condition else []
            count = 0
            while pending:
                node, depth = pending.pop()
                count += 1
                if depth > 8 or count > 100:
                    raise ValueError("Condición demasiado compleja")
                if isinstance(node, Group):
                    pending.extend((child, depth + 1) for child in node.args)
                    continue
                question = questions.get(node.field)
                if question is None:
                    raise ValueError("Pregunta inexistente")
                if node.op == "EXISTS":
                    valid = "value" not in node.model_fields_set
                elif node.op == "IN":
                    valid = (
                        isinstance(node.value, list)
                        and 0 < len(node.value) <= 30
                        and all(question.accepts(value) for value in node.value)
                    )
                else:
                    valid = question.accepts(node.value)
                    if node.op in {"GT", "GTE", "LT", "LTE"}:
                        valid = valid and question.type == "integer"
                if not valid:
                    raise ValueError("Operando inválido")
        tuple(TopologicalSorter(requirements).static_order())
        return self

    def ordered_requirements(self):
        items = {item.id: item for item in self.requirements}
        order = TopologicalSorter(
            {key: item.dependencies for key, item in items.items()}
        ).static_order()
        return [items[key] for key in order]


def evaluate(node, questions, answers):
    if node is None:
        return True
    if isinstance(node, Group):
        values = [evaluate(child, questions, answers) for child in node.args]
        decisive = node.op == "OR"
        if any(value is decisive for value in values):
            return decisive
        return None if None in values else not decisive

    value = answers.get(node.field)
    if not questions[node.field].accepts(value):
        return None
    if node.op == "EXISTS":
        return True
    if node.op == "IN":
        return value in node.value
    from operator import eq, ge, gt, le, lt, ne

    return {"EQ": eq, "NEQ": ne, "GT": gt, "GTE": ge, "LT": lt, "LTE": le}[node.op](
        value, node.value
    )


def can_prepare(item):
    return (
        not item.get("stage_locked", False)
        and item["applicability"] in {"APPLICABLE", "NEEDS_REVIEW"}
        and item["type"] != "INFORMATION"
    )


def requirement_stage(item):
    if item.stage:
        return item.stage
    title = item.title.casefold()
    if item.type != "DOCUMENT":
        if "entrevista" in title:
            return "INTERVIEW"
        if any(term in title for term in ("examen", "prueba de", "evaluación técnica")):
            return "EXAM"
        if any(
            term in title
            for term in (
                "revisión documental",
                "evaluación curricular",
                "lista de aptos",
            )
        ):
            return "SCREENING"
        if any(term in title for term in ("resultados", "lista de ganadores")):
            return "RESULTS"
    return "DOCUMENTS" if item.type != "INFORMATION" else "OTHER"


def build_route(procedure, answers, completion, confirmed_stages=()):
    questions = {question.id: question for question in procedure.questions}
    gates = {gate.stage for gate in procedure.stage_gates}
    stage_order = list(dict.fromkeys([*procedure.stage_order, *STAGES]))
    items = []
    for requirement in procedure.ordered_requirements():
        status = "NEEDS_REVIEW"
        if requirement.verification_status == "TEXT_MATCHED":
            result = evaluate(requirement.condition, questions, answers)
            if requirement.institution_scope in {"PUBLIC", "PRIVATE"}:
                institution = answers.get(INSTITUTION_QUESTION)
                if institution is None and result is not False:
                    result = None
                elif (
                    institution is not None
                    and institution != requirement.institution_scope
                ):
                    result = False
            status = {
                True: "APPLICABLE",
                False: "NOT_APPLICABLE",
                None: "UNDETERMINED",
            }[result]
        stage = requirement_stage(requirement)
        items.append(
            {
                **requirement.model_dump(),
                "applicability": status,
                "completion": completion.get(requirement.id, "PENDING"),
                "stage": stage,
                "stage_locked": stage in gates and stage not in confirmed_stages,
            }
        )
    items.sort(key=lambda item: stage_order.index(item["stage"]))
    return items, summarize_progress(items)


def summarize_progress(items, include_locked=False):
    applicable = [item for item in items if item["applicability"] == "APPLICABLE"]
    required = [
        item
        for item in items
        if item["mandatory"]
        and can_prepare({**item, "stage_locked": False} if include_locked else item)
    ]
    completed = sum(item["completion"] == "COMPLETED" for item in required)
    undetermined = sum(item["applicability"] == "UNDETERMINED" for item in items)
    needs_review = sum(item["applicability"] == "NEEDS_REVIEW" for item in items)
    return {
        "completed": completed,
        "applicable": len(required),
        "pending": len(required) - completed,
        "undetermined": undetermined,
        "needs_review": needs_review,
        "optional": sum(not item["mandatory"] for item in applicable),
        "percent": round(100 * completed / len(required)) if required else None,
    }
