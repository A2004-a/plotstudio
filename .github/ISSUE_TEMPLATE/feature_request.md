name: Feature Request
description: Suggest an analysis suite, plot type, or UX improvement
title: "[Feature]: "
labels: [ enhancement ]
body:
  - type: textarea
    id: problem
    attributes:
      label: Scientific / Workflow Need
      description: Describe the graph type, analysis method, or UI improvement you would like.
    validations:
      required: true
  - type: textarea
    id: proposal
    attributes:
      label: Proposed Design
      description: Optional notes on inputs, expected output, or menu placement.
