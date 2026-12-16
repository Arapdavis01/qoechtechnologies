/* Case studies shown in the "View Case Study" modals.
   Client names, data and addresses are deliberately NOT used here.
   Edit text here; the page code does not need to change. */

const base = { status: 'Delivered', statusClass: 'status-live', image: '', liveUrl: '' };

export const projectData = {
  retail: { ...base,
    title: 'Retail Inventory & Sales System',
    category: 'Retail & Inventory',
    overview: 'A management system for a hardware retailer that needed to manage a large product catalog, track sales and monitor stock levels without spreadsheets.',
    problem: 'Hardware stores deal with hundreds of products, varying units and fast-moving stock. Manual tracking leads to stockouts, overstocking and difficulty knowing what is actually selling.',
    solution: 'We built a system that handles inventory tracking, sales processing, purchase recording and business reporting, designed around how hardware stores actually operate.',
    features: ['Inventory management for large catalogs', 'Fast sales processing and receipts', 'Low-stock alerts and reorder tracking', 'Purchase and supplier records', 'Daily, weekly and monthly business reports'],
    tech: ['HTML', 'CSS', 'JavaScript', 'PHP', 'MySQL'],
    outcome: 'Improved inventory accuracy and gave the owners a clear view of stock and sales for better decisions.'
  },
  agri: { ...base,
    title: 'Agri-Retail Management System',
    category: 'Inventory & Sales',
    overview: 'A complete system for tracking sales, stock levels, purchases and inventory in an agrovet business.',
    problem: 'Agrovet businesses struggled with manual inventory tracking, leading to stockouts, overstocking and difficulty reconciling sales and purchases.',
    solution: 'We developed a full inventory management system with real-time stock tracking, sales recording, purchase management and reporting.',
    features: ['Real-time sales and stock tracking', 'Purchase and supplier management', 'Low-stock alerts', 'Product categorization', 'Sales and inventory reports'],
    tech: ['HTML', 'CSS', 'JavaScript', 'PHP', 'MySQL'],
    outcome: 'The system tracks all inventory movements and provides real-time stock visibility for better business decisions.'
  },
  property: { ...base,
    title: 'Property Management System',
    category: 'Property Management',
    overview: 'A system for managing multi-unit apartments: properties, tenants, rent and maintenance in one place.',
    problem: 'Rent records, tenant details and maintenance requests were spread across notebooks and messages, which made follow-up slow and arrears hard to see.',
    solution: 'We built a single system where the manager records tenants and units, tracks rent and balances, and follows maintenance from request to completion.',
    features: ['Properties, units and tenant records', 'Rent tracking and balances', 'Maintenance requests and follow-up', 'Staff tasks', 'Reports for the manager'],
    tech: ['Node.js', 'PostgreSQL'],
    outcome: 'Rent, tenants and maintenance are handled from one system instead of separate records.'
  },
  community: { ...base,
    title: 'Website + Web Application for a Community Organisation',
    category: 'Website & Web App',
    overview: 'A public website connected to a web application that a community organisation uses to run its work.',
    problem: 'The organisation needed a professional public presence and a dependable system behind it, without managing servers or databases themselves.',
    solution: 'We built the website and the web application as one connected setup, hosted on a managed database, and we monitor it so problems are caught early.',
    features: ['Public website integrated with the web application', 'Managed PostgreSQL database', 'Uptime and certificate monitoring', 'Ongoing technical support from Qoech'],
    tech: ['HTML', 'CSS', 'JavaScript', 'PostgreSQL'],
    outcome: 'The website and the system behind it work together, and we keep an eye on them.'
  },
  hospitality: { ...base,
    title: 'Hospitality Website',
    category: 'Hospitality & Web',
    overview: 'A modern, mobile-first website designed to present a resort, its rooms, amenities and location with clarity.',
    problem: 'The resort needed a professional online presence that matched the experience of the property itself, and that worked flawlessly on mobile, where most guests browse.',
    solution: 'We designed and built a clean, fast, responsive website focused on visuals, clarity and easy navigation.',
    features: ['Mobile-first responsive layout', 'Clean presentation of rooms and amenities', 'Photo and content sections', 'Location and contact information', 'Fast loading performance'],
    tech: ['HTML5', 'CSS3', 'JavaScript'],
    outcome: 'A professional online presence that reflects the resort\'s brand and works across all devices.'
  }
};
