name: Bug Report
description: Report a UI, plotting, calculation, or export bug in PlotStudio
title: "[Bug]: "
labels: [ bug ]
body:
  - type: textarea
    id: summary
    attributes:
      label: Description
      description: Clear summary of what went wrong and what you expected.
    validations:
      required: true
  - type: textarea
    id: repro
    attributes:
      label: Steps to Reproduce
      placeholder: |
        1. Open index.html (via file:// or HTTP)
        2. Enter sample data in Book1
        3. Run ...
    validations:
      required: true
  - type: dropdown
    id: launch_mode
    attributes:
      label: Launch Mode
      options:
        - Local file:// (index.html)
        - Local HTTP dev server (npm start)
        - GitHub Pages / static web host
        - Single-file bundle (dist/PlotStudio.html)
  - type: input
    id: browser
    attributes:
      label: Browser & OS
      placeholder: Chrome 130 / Windows 11
