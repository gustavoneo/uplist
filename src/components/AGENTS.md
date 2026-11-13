# Transfer presentation
- Transfer layouts use PanelTransferVisuals and scoped transfer tokens; explicit choices invoke useTransferScroll after rendering the next action, never on initial reads or typing, to preserve orientation and reduced-motion preferences.
- Panel grids align cards at the start without shared fractional row heights so editing one card cannot stretch its siblings.