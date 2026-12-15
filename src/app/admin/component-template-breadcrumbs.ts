import { BreadcrumbItem } from '../components/breadcrumbs/breadcrumbs.component';

/** The trail shared by the custom template pages: component templates › named template › leaf. */
export function componentTemplateBreadcrumbs(
  componentName: string,
  design?: { id: number; name: string },
  leaf?: string,
): BreadcrumbItem[] {
  const items: BreadcrumbItem[] = [
    { label: $localize`:@@nav.admin:Admin`, link: '/admin' },
    { label: $localize`:@@admin.frontendTemplates:Custom Templates`, link: '/admin/frontend-templates' },
    {
      label: $localize`:@@admin.componentDesigns.breadcrumb:${componentName}:INTERPOLATION: templates`,
      link: '/admin/frontend-templates/designs',
      queryParams: { name: componentName },
    },
  ];
  if (design) {
    items.push({
      label: design.name,
      link: '/admin/frontend-templates/design',
      queryParams: { id: String(design.id) },
    });
  }
  if (leaf) {
    items.push({ label: leaf });
  }
  // The current page is the last item and is not a link.
  const last = items[items.length - 1];
  items[items.length - 1] = { label: last.label };
  return items;
}
